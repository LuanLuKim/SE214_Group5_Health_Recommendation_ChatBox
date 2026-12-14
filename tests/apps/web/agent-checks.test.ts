import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createAgentCheck,
  getAgentCheck,
  getAgentChecks,
} from '../../../apps/web/src/modules/knowledge/agent-check-api';
import {
  agentQuery,
  defaultAgentFilters,
  parseAgentCheck,
} from '../../../apps/web/src/modules/knowledge/agent-check-state';
import { agentCheckInputSchema } from '@health/contracts';
const input = {
  question: '[TEST] Câu hỏi',
  answer: '[TEST] Trả lời',
  references: [],
  verdict: 'FAIL' as const,
  note: '',
  errorCategory: null,
};
test('agent list keeps filters and paging on private review API', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url: Parameters<typeof fetch>[0]) => {
    const parsed = new URL(String(url), 'http://localhost');
    assert.equal(parsed.pathname, '/api/v1/knowledge/agent-checks');
    assert.deepEqual(Object.fromEntries(parsed.searchParams), {
      limit: '20',
      offset: '20',
      verdict: 'FAIL',
      errorCategory: 'RULE',
      from: '2026-12-14T00:00:00Z',
      to: '2026-12-15T00:00:00Z',
    });
    return Response.json({ data: [] });
  });
  await getAgentChecks({
    verdict: 'FAIL',
    errorCategory: 'RULE',
    from: '2026-12-14T00:00:00Z',
    to: '2026-12-15T00:00:00Z',
    offset: 20,
  });
});
test('manual input allows missing sources, trims text and rejects unsafe or oversized references', () => {
  assert.equal(
    agentCheckInputSchema.parse({ ...input, question: '  [TEST]  ' }).question,
    '[TEST]',
  );
  for (const url of ['javascript:alert(1)', '/relative', 'https://user:password@example.invalid'])
    assert.equal(
      agentCheckInputSchema.safeParse({ ...input, references: [{ name: '[TEST]', url }] }).success,
      false,
    );
  assert.equal(
    agentCheckInputSchema.safeParse({
      ...input,
      references: Array.from({ length: 21 }, () => ({
        name: '[TEST]',
        url: 'https://example.invalid',
      })),
    }).success,
    false,
  );
});
test('POST uses CSRF and never forwards actor, timestamps or session identifiers', async (t) => {
  let posts = 0;
  t.mock.method(
    globalThis,
    'fetch',
    async (url: Parameters<typeof fetch>[0], init?: RequestInit) => {
      if (String(url).endsWith('/csrf')) return Response.json({ data: { token: 'test' } });
      posts++;
      assert.equal(init?.method, 'POST');
      assert.equal(init?.credentials, 'include');
      assert.equal(new Headers(init?.headers).get('X-XSRF-TOKEN'), 'test');
      assert.deepEqual(JSON.parse(String(init?.body)), input);
      return Response.json({ data: {} }, { status: 201 });
    },
  );
  await createAgentCheck({
    ...input,
    reviewerId: 'must-not-forward',
    sessionId: 'must-not-forward',
  } as Parameters<typeof createAgentCheck>[0]);
  assert.equal(posts, 1);
});
test('metadata is read from server and unsupported identity fields are rejected', () => {
  const record = {
    ...input,
    id: '00000000-0000-4000-8000-000000000001',
    reviewerId: null,
    reviewedAt: '2026-12-14T00:00:00Z',
  };
  assert.deepEqual(parseAgentCheck(record), record);
  assert.throws(() => parseAgentCheck({ ...record, userId: 'must-not-render' } as typeof record));
  assert.throws(() => parseAgentCheck({ ...record, reviewedAt: 'invalid' }));
});
test('time filter reuses local-to-UTC boundaries and rejects reversed ranges', () => {
  assert.deepEqual(agentQuery(defaultAgentFilters), {});
  assert.throws(() =>
    agentQuery({ ...defaultAgentFilters, from: '2026-12-14T12:00', to: '2026-12-14T11:00' }),
  );
});
test('detail addresses only the selected record, never chat history', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url: Parameters<typeof fetch>[0]) => {
    assert.ok(String(url).endsWith('/knowledge/agent-checks/id%2Fpart'));
    return Response.json({ data: {} });
  });
  await getAgentCheck('id/part');
});
