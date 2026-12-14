import assert from 'node:assert/strict';
import test from 'node:test';
import {
  editorialReviewHref,
  editorialReviewRoute,
} from '../../../apps/web/src/modules/knowledge/review-navigation';
import {
  decideEditorialReview,
  getEditorialReview,
} from '../../../apps/web/src/modules/knowledge/review-api';
import { resolveView } from '../../../apps/web/src/routes';
const id = '00000000-0000-4000-8000-000000000001',
  version = 'c'.repeat(64);
test('all four types share one route; legacy M1 links resolve to the same workspace', () => {
  for (const subjectType of ['ARTICLE', 'TEMPLATE', 'RULE', 'CHUNK'] as const)
    assert.deepEqual(editorialReviewRoute(editorialReviewHref(id, subjectType)), {
      id,
      subjectType,
    });
  assert.equal(resolveView('#expert/reviews'), resolveView('#expert/review'));
  assert.equal(editorialReviewRoute('#expert/review?id=id&subjectType=FEEDBACK'), null);
});
test('shared workspace loads a validated CHUNK once and retains its version', async (t) => {
  let calls = 0;
  const detail = {
    subjectType: 'CHUNK',
    item: {
      id,
      subjectType: 'CHUNK',
      title: '[TEST]',
      sourceName: '[TEST]',
      updatedAt: '2026-12-14T00:00:00Z',
      reviewStatus: 'PENDING_REVIEW',
      version,
    },
    content: {
      id,
      articleTitle: '[TEST]',
      articleReviewStatus: 'APPROVED',
      heading: null,
      headingPath: [],
      text: '[TEST]',
      originalText: null,
      language: 'vi',
      fetchedAt: '2026-12-14T00:00:00Z',
      scopeTags: [],
      ruleTags: [],
      translationStatus: null,
      sourceUrl: 'https://example.invalid',
    },
  };
  t.mock.method(globalThis, 'fetch', async (input: Parameters<typeof fetch>[0]) => {
    calls++;
    const url = new URL(String(input), 'http://localhost');
    assert.equal(url.searchParams.get('subjectType'), 'CHUNK');
    return Response.json({ data: detail });
  });
  assert.equal((await getEditorialReview(id, 'CHUNK')).data.item.version, version);
  assert.equal(calls, 1);
});
test('M1 decisions use the same ID but explicit type, unchanged version and CSRF', async (t) => {
  const writes: unknown[] = [];
  t.mock.method(
    globalThis,
    'fetch',
    async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
      if (String(input).endsWith('/csrf')) return Response.json({ data: { token: 'test' } });
      assert.equal(new Headers(init?.headers).get('X-XSRF-TOKEN'), 'test');
      writes.push(JSON.parse(String(init?.body)));
      return Response.json({ data: {} });
    },
  );
  for (const subjectType of ['RULE', 'CHUNK'] as const)
    await decideEditorialReview(id, {
      subjectType,
      decision: 'RETURNED',
      version,
      note: '[TEST] Cần sửa',
    });
  assert.deepEqual(
    writes,
    ['RULE', 'CHUNK'].map((subjectType) => ({
      subjectType,
      decision: 'RETURNED',
      version,
      note: '[TEST] Cần sửa',
    })),
  );
});
