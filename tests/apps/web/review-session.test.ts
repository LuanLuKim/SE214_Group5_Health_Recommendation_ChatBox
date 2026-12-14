import test from 'node:test';
import assert from 'node:assert/strict';
import { getJson, sendJson } from '../../../apps/web/src/lib/api';
for (const route of [
  'reviews?limit=20',
  'feedback?status=OPEN',
  'agent-checks?limit=20',
  'agent-checks/00000000-0000-4000-8000-000000000001',
]) {
  test(`expired access on private GET ${route} refreshes once`, async (t) => {
    const calls: string[] = [];
    const path = `/api/v1/knowledge/${route}`;
    t.mock.method(globalThis, 'fetch', async (input: Parameters<typeof fetch>[0]) => {
      const url = String(input);
      calls.push(url);
      if (url.endsWith('/csrf')) return Response.json({ data: { token: 'test' } });
      if (url.endsWith('/refresh')) return Response.json({ data: null });
      return calls.length === 1 ? new Response(null, { status: 401 }) : Response.json({ data: [] });
    });
    await getJson(path);
    assert.deepEqual(calls, [path, '/api/v1/csrf', '/api/v1/accounts/refresh', path]);
  });
}
test('uncertain review writes never trigger automatic refresh/replay', async (t) => {
  const calls: string[] = [];
  t.mock.method(globalThis, 'fetch', async (input: Parameters<typeof fetch>[0]) => {
    const url = String(input);
    calls.push(url);
    return url.endsWith('/csrf')
      ? Response.json({ data: { token: 'test' } })
      : new Response(null, { status: 503 });
  });
  await assert.rejects(sendJson('POST', '/api/v1/knowledge/agent-checks', {}));
  assert.deepEqual(calls, ['/api/v1/csrf', '/api/v1/knowledge/agent-checks']);
});
