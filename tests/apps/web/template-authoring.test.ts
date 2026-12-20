import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { TemplateDraft, ReviewStatus } from '@health/contracts';
import {
  getAuthoringTemplate,
  createAuthoringTemplate,
  updateAuthoringTemplate,
} from '../../../apps/web/src/modules/knowledge/authoring-api';
import {
  templateFields,
  validateTemplate,
  emptyTemplateFields,
} from '../../../apps/web/src/modules/knowledge/template-editor';
import {
  authoringRoute,
  authoringTemplateHref,
  newTemplateHref,
} from '../../../apps/web/src/modules/knowledge/authoring-navigation';
import { TemplateDraftDetail } from '../../../apps/web/src/modules/knowledge/TemplateDraftDetail';

const template: TemplateDraft = {
  id: 'same-id',
  title: '[TEST] Mẫu',
  goal: 'SLEEP',
  summary: '',
  activities: [{ id: 'activity-1', title: '[TEST] Hoạt động' }],
  durationDays: 7,
  notSuitableFor: [],
  excludedAllergens: [],
  requiresProfile: false,
  applicability: '[TEST] Điều kiện',
  advisory: '[TEST] Hỏi ý kiến',
  sourceName: '[TEST] Nguồn',
  sourceUrl: 'https://example.invalid/source',
  sourceUpdatedAt: '2026-12-01T14:20:00+07:00',
  copyrightNotes: '',
  verifiedAt: null,
  reviewStatus: 'DRAFT',
  createdBy: null,
  updatedBy: null,
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
  revision: 1,
  submittedAt: null,
  submittedBy: null,
};
const fields = () => templateFields(template);

test('template routes encode ids and stay distinct from articles with the same id', () => {
  assert.deepEqual(authoringRoute(newTemplateHref), { mode: 'new-template' });
  const id = 'test?article=other/#';
  assert.deepEqual(authoringRoute(authoringTemplateHref(id)), { mode: 'template-detail', id });
  assert.deepEqual(authoringRoute(authoringTemplateHref(id, true)), { mode: 'template-edit', id });
});

test('empty template requires all mandatory fields and legacy templates can be completed', () => {
  const errors = validateTemplate(emptyTemplateFields()).errors;
  for (const key of [
    'title',
    'goal',
    'activities',
    'durationDays',
    'applicability',
    'advisory',
    'sourceName',
    'sourceUrl',
  ])
    assert.ok(errors[key]);
  const legacy = templateFields({
    ...template,
    durationDays: null,
    activities: [],
    sourceName: '',
    sourceUrl: '',
  });
  assert.equal(legacy.durationDays, '');
  assert.ok(validateTemplate(legacy).errors.activities);
  assert.deepEqual(validateTemplate(fields(), template).errors, {});
});

test('goals and duration accept boundaries and reject out of range, fractional and unknown values', () => {
  for (const goal of ['SLEEP', 'MAINTAIN', 'GAIN', 'LOSE'])
    assert.equal(validateTemplate({ ...fields(), goal }).errors.goal, undefined);
  assert.ok(validateTemplate({ ...fields(), goal: 'UNKNOWN' }).errors.goal);
  for (const durationDays of ['1', '365'])
    assert.equal(validateTemplate({ ...fields(), durationDays }).errors.durationDays, undefined);
  for (const durationDays of ['', '0', '366', '-1', '1.5', '1e2', 'abc'])
    assert.ok(validateTemplate({ ...fields(), durationDays }).errors.durationDays);
});

test('activities require unique trimmed ids and titles and enforce server limits', () => {
  const input = fields();
  input.activities.push({ id: ' activity-1 ', title: '' });
  const errors = validateTemplate(input).errors;
  assert.ok(errors['activity-1-id']);
  assert.ok(errors['activity-1-title']);
  assert.ok(
    validateTemplate({
      ...fields(),
      activities: [{ id: 'x'.repeat(101), title: 'x'.repeat(301), description: 'x'.repeat(2001) }],
    }).errors['activity-0-description'],
  );
  const activities = Array.from({ length: 100 }, (_, index) => ({
    id: String(index),
    title: '[TEST]',
  }));
  assert.equal(validateTemplate({ ...fields(), activities }).errors.activities, undefined);
  assert.ok(
    validateTemplate({ ...fields(), activities: [...activities, { id: 'extra', title: '[TEST]' }] })
      .errors.activities,
  );
});

test('list inputs trim lines, omit empty lines, and enforce per-entry and count limits', () => {
  const result = validateTemplate({
    ...fields(),
    notSuitableFor: '  [TEST] A \r\n\n[TEST] B  ',
    excludedAllergens: '[TEST] C',
  });
  assert.deepEqual(result.input.notSuitableFor, ['[TEST] A', '[TEST] B']);
  assert.deepEqual(result.input.excludedAllergens, ['[TEST] C']);
  assert.ok(
    validateTemplate({ ...fields(), excludedAllergens: 'x'.repeat(201) }).errors.excludedAllergens,
  );
  assert.ok(
    validateTemplate({ ...fields(), notSuitableFor: Array(51).fill('[TEST]').join('\n') }).errors
      .notSuitableFor,
  );
  assert.equal(
    validateTemplate({ ...fields(), notSuitableFor: Array(50).fill('x'.repeat(200)).join('\n') })
      .errors.notSuitableFor,
    undefined,
  );
});

test('template source validation retains timestamps and rejects unsafe sources and impossible dates', () => {
  assert.equal(
    validateTemplate(fields(), template).input.sourceUpdatedAt,
    template.sourceUpdatedAt,
  );
  assert.equal(validateTemplate({ ...fields(), sourceUpdatedAt: '' }).input.sourceUpdatedAt, null);
  assert.ok(
    validateTemplate({ ...fields(), sourceUpdatedAt: '31/02/2026' }).errors.sourceUpdatedAt,
  );
  assert.ok(
    validateTemplate({ ...fields(), sourceUrl: 'https://user:pass@example.invalid' }).errors
      .sourceUrl,
  );
  for (const key of ['summary', 'applicability', 'advisory', 'copyrightNotes'] as const)
    assert.ok(validateTemplate({ ...fields(), [key]: 'x'.repeat(3001) }).errors[key]);
});

test('template GET/POST/PATCH use private paths, CSRF and omit editorial and injected activity metadata', async (t) => {
  const calls: { path: string; method: string; body: any }[] = [];
  t.mock.method(
    globalThis,
    'fetch',
    async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
      const path = new URL(String(input), 'http://localhost').pathname,
        method = init?.method ?? 'GET';
      calls.push({ path, method, body: init?.body ? JSON.parse(String(init.body)) : null });
      assert.equal(init?.credentials, 'include');
      if (path.endsWith('/csrf')) return Response.json({ data: { token: 'test-csrf' } });
      if (method !== 'GET')
        assert.equal(new Headers(init?.headers).get('X-XSRF-TOKEN'), 'test-csrf');
      return Response.json({ data: template });
    },
  );
  await getAuthoringTemplate('id/?x');
  const injected = {
    ...template,
    activities: [{ ...template.activities[0]!, actor: 'unexpected' }],
  };
  await createAuthoringTemplate(injected);
  await updateAuthoringTemplate('id/?x', injected);
  assert.equal(calls[0]?.path, '/api/v1/knowledge/authoring/templates/id%2F%3Fx');
  assert.deepEqual(
    calls.map((call) => call.method),
    ['GET', 'GET', 'POST', 'GET', 'PATCH'],
  );
  for (const call of calls.filter((call) => call.method !== 'GET')) {
    assert.equal(call.body.revision, undefined);
    assert.equal(call.body.reviewStatus, undefined);
    assert.equal(call.body.verifiedAt, undefined);
    assert.equal(call.body.activities[0].actor, undefined);
    assert.deepEqual(Object.keys(call.body).sort(), [
      'activities',
      'advisory',
      'applicability',
      'copyrightNotes',
      'durationDays',
      'excludedAllergens',
      'goal',
      'notSuitableFor',
      'requiresProfile',
      'sourceName',
      'sourceUpdatedAt',
      'sourceUrl',
      'summary',
      'title',
    ]);
  }
});

test('detail reads every field safely and only draft/returned templates expose edit actions', () => {
  for (const reviewStatus of [
    'DRAFT',
    'RETURNED',
    'PENDING_REVIEW',
    'APPROVED',
    'RETIRED',
  ] as ReviewStatus[]) {
    const html = renderToStaticMarkup(
      createElement(TemplateDraftDetail, {
        template: {
          ...template,
          reviewStatus,
          advisory: '<script>alert(1)</script>',
          sourceUrl: 'javascript:alert(1)',
        },
      }),
    );
    assert.equal(html.includes('Sửa nội dung'), ['DRAFT', 'RETURNED'].includes(reviewStatus));
    assert.ok(html.includes('Thời lượng (ngày)'));
    assert.ok(html.includes('Chưa xác minh'));
    assert.ok(html.includes('&lt;script&gt;'));
    assert.ok(!html.includes('<script>'));
    assert.ok(!html.includes('href="javascript:'));
  }
});
