import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { RuleDraftInput, SafetyRule } from '@health/contracts';
import { ApiError } from '../../../apps/web/src/lib/api';
import Page from '../../../apps/web/src/modules/safety/Page';
import { rulesClient } from '../../../apps/web/src/modules/safety/client';
import {
  emptyRuleForm,
  errorView,
  filterRules,
  formatRuleDate,
  formFromRule,
  ruleActions,
  validateRuleForm,
} from '../../../apps/web/src/modules/safety/rules';

const draft: RuleDraftInput = {
  name: '[TEST] Quy tắc cảnh báo',
  conditions: { all: ['cough'], any: [] },
  requiredFields: ['fever'],
  careLevel: 'SEEK_CARE_SOON',
  specialtyIds: [],
  sourceName: 'Nguồn kiểm thử',
  sourceUrl: 'https://example.invalid/rules/test',
};

const savedRule: SafetyRule = {
  ...draft,
  id: 'test-rule',
  reviewStatus: 'DRAFT',
  isSynthetic: false,
  createdAt: '2026-12-07T08:04:00Z',
  updatedAt: '2026-12-07T08:04:00Z',
};

test('the Safety Gate route renders the rule authoring workspace', () => {
  const html = renderToStaticMarkup(createElement(Page));
  assert.match(html, /Quy tắc dấu hiệu cảnh báo/);
  assert.match(html, /Soạn quy tắc/);
  assert.match(html, /Lọc theo trạng thái/);
});

test('the status filter and authoring actions follow the stored review state', () => {
  const pending = { ...savedRule, id: 'pending', reviewStatus: 'PENDING_REVIEW' as const };
  assert.deepEqual(filterRules([pending, savedRule], 'DRAFT'), [savedRule]);
  assert.deepEqual(filterRules([pending, savedRule], 'ALL'), [pending, savedRule]);
  for (const reviewStatus of ['DRAFT', 'RETURNED'] as const) {
    assert.equal(ruleActions({ ...savedRule, reviewStatus }).canEdit, true);
    assert.equal(ruleActions({ ...savedRule, reviewStatus }).canSubmit, true);
  }
  for (const reviewStatus of ['PENDING_REVIEW', 'APPROVED', 'RETIRED'] as const) {
    assert.equal(ruleActions({ ...savedRule, reviewStatus }).canEdit, false);
    assert.equal(ruleActions({ ...savedRule, reviewStatus }).canSubmit, false);
  }
  assert.equal(ruleActions({ ...savedRule, sourceUrl: '' }).canSubmit, false);
  assert.equal(
    ruleActions({ ...savedRule, sourceUrl: 'https://user@example.invalid/' }).canSubmit,
    false,
  );
  assert.equal(
    ruleActions({ ...savedRule, conditions: { all: [], any: ['cough'] } }).canSubmit,
    false,
  );
  assert.equal(ruleActions({ ...savedRule, isSynthetic: true }).canSubmit, false);
});

test('the draft form normalizes list fields and reports missing or unsafe input', () => {
  const form = { ...formFromRule(draft), any: ' fever\r\n\r\n wheeze ', name: '  Quy tắc  ' };
  const result = validateRuleForm(form);
  assert.ok(result.ok);
  assert.equal(result.input.name, 'Quy tắc');
  assert.deepEqual(result.input.conditions.any, ['fever', 'wheeze']);

  const empty = validateRuleForm(emptyRuleForm);
  assert.ok(!empty.ok);
  assert.ok(empty.errors.all);
  assert.ok(empty.errors.careLevel);
  assert.ok(empty.errors.sourceName);
  assert.ok(empty.errors.sourceUrl);
  const badSource = validateRuleForm({ ...form, sourceUrl: 'https://user@example.invalid/' });
  assert.ok(!badSource.ok);
  assert.ok(badSource.errors.sourceUrl);
});

test('rule dates use the Vietnamese day and month order and 24-hour time', () => {
  assert.match(formatRuleDate(savedRule.updatedAt), /^0[6-8]\/12\/2026 (?:[01]\d|2[0-3]):[0-5]\d$/);
});

test('rule writes use the real endpoints with cookies and a fresh CSRF token', async (t) => {
  const calls: Array<{ path: string; method: string; token: string | null; body: unknown }> = [];
  let csrfRequests = 0;
  const pending = { ...savedRule, reviewStatus: 'PENDING_REVIEW' };
  t.mock.method(
    globalThis,
    'fetch',
    async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
      const path = new URL(String(input), 'http://localhost').pathname;
      const method = init?.method ?? 'GET';
      assert.equal(init?.credentials, 'include');
      calls.push({
        path,
        method,
        token: new Headers(init?.headers).get('X-XSRF-TOKEN'),
        body: init?.body === undefined ? undefined : JSON.parse(String(init.body)),
      });
      if (path === '/api/v1/csrf')
        return Response.json({ data: { token: `csrf-${++csrfRequests}` } });
      if (path.endsWith('/submit')) return Response.json({ data: pending });
      return Response.json({
        data: path.endsWith('/rules') && method === 'GET' ? [savedRule] : savedRule,
      });
    },
  );

  assert.deepEqual(await rulesClient.list(), [savedRule]);
  assert.deepEqual(await rulesClient.get('id/with slash'), savedRule);
  assert.deepEqual(await rulesClient.create(draft), savedRule);
  assert.deepEqual(await rulesClient.update(savedRule.id, draft), savedRule);
  assert.deepEqual(await rulesClient.submit(savedRule.id), pending);
  assert.deepEqual(
    calls.map(({ path, method, token }) => [path, method, token]),
    [
      ['/api/v1/safety/rules', 'GET', null],
      ['/api/v1/safety/rules/id%2Fwith%20slash', 'GET', null],
      ['/api/v1/csrf', 'GET', null],
      ['/api/v1/safety/rules', 'POST', 'csrf-1'],
      ['/api/v1/csrf', 'GET', null],
      ['/api/v1/safety/rules/test-rule', 'PATCH', 'csrf-2'],
      ['/api/v1/csrf', 'GET', null],
      ['/api/v1/safety/rules/test-rule/submit', 'POST', 'csrf-3'],
    ],
  );
  assert.deepEqual(calls[3]?.body, draft);
  assert.deepEqual(calls[5]?.body, draft);
  assert.equal(calls[7]?.body, undefined);
});

test('a rejected save retains the API error envelope and explains invalid fact codes', async (t) => {
  t.mock.method(globalThis, 'fetch', async (input: Parameters<typeof fetch>[0]) => {
    if (String(input).endsWith('/csrf')) return Response.json({ data: { token: 'csrf' } });
    return Response.json(
      {
        error: {
          code: 'UNKNOWN_SAFETY_FACT',
          message: 'Mã fact không hợp lệ.',
          requestId: 'test-ref',
        },
      },
      { status: 400 },
    );
  });

  await assert.rejects(rulesClient.create(draft), (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.code, 'UNKNOWN_SAFETY_FACT');
    assert.equal(error.requestId, 'test-ref');
    assert.match(errorView(error).message, /từ điển/i);
    return true;
  });
});

test('a stale update requires reloading and session errors point to sign-in', () => {
  assert.equal(errorView(new ApiError(409, 'RULE_CHANGED', 'Xung đột', 'r')).reload, true);
  assert.match(
    errorView(new ApiError(401, 'SESSION_INVALID', 'Phiên hết hạn', 'r')).message,
    /đăng nhập/i,
  );
  assert.match(errorView(new TypeError('Failed to fetch')).message, /kết nối/i);
});
