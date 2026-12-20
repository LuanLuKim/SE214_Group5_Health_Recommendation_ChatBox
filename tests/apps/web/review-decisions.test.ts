import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decideEditorialReview,
  getEditorialReview,
} from '../../../apps/web/src/modules/knowledge/review-api';
import {
  editorialReviewHref,
  editorialReviewRoute,
} from '../../../apps/web/src/modules/knowledge/review-navigation';
import { ApiError } from '../../../apps/web/src/lib/api';
import { reviewDecisionInputSchema } from '@health/contracts';

test('review deep links retain the id and explicit subject type', () => {
  assert.deepEqual(editorialReviewRoute(editorialReviewHref('id & +', 'TEMPLATE')), {
    id: 'id & +',
    subjectType: 'TEMPLATE',
  });
  assert.deepEqual(editorialReviewRoute('#expert/review?id=id&subjectType=RULE'), {
    id: 'id',
    subjectType: 'RULE',
  });
  assert.deepEqual(editorialReviewRoute('#expert/reviews?id=id&subjectType=CHUNK'), {
    id: 'id',
    subjectType: 'CHUNK',
  });
});
test('detail uses private review endpoint with explicit type', async (t) => {
  t.mock.method(globalThis, 'fetch', async (input: Parameters<typeof fetch>[0]) => {
    const url = new URL(String(input), 'http://localhost');
    assert.equal(url.pathname, '/api/v1/knowledge/reviews/id%2Fpart');
    assert.equal(url.searchParams.get('subjectType'), 'ARTICLE');
    return Response.json({ data: { subjectType: 'ARTICLE' } });
  });
  await getEditorialReview('id/part', 'ARTICLE');
});
test('decision sends only contract fields with original version and CSRF; does not retry conflicts', async (t) => {
  let writes = 0;
  t.mock.method(
    globalThis,
    'fetch',
    async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
      if (String(input).endsWith('/csrf')) return Response.json({ data: { token: 'test-csrf' } });
      writes++;
      assert.equal(init?.method, 'POST');
      assert.equal(init?.credentials, 'include');
      assert.equal(new Headers(init?.headers).get('X-XSRF-TOKEN'), 'test-csrf');
      assert.deepEqual(JSON.parse(String(init?.body)), {
        subjectType: 'TEMPLATE',
        decision: 'RETURNED',
        version: 'b'.repeat(64),
        note: 'Cần sửa',
      });
      return Response.json(
        { error: { code: 'REVIEW_SUBJECT_CHANGED', message: 'Changed', requestId: 'test' } },
        { status: 409 },
      );
    },
  );
  await assert.rejects(
    decideEditorialReview('id', {
      subjectType: 'TEMPLATE',
      decision: 'RETURNED',
      version: 'b'.repeat(64),
      note: 'Cần sửa',
      reviewerId: 'must-not-send',
    } as Parameters<typeof decideEditorialReview>[1]),
    (error) => error instanceof ApiError && error.status === 409,
  );
  assert.equal(writes, 1);
});
test('decision validation requires a meaningful return reason and rejects NUL and oversized notes', () => {
  const input = {
    subjectType: 'ARTICLE',
    decision: 'RETURNED',
    version: 'a'.repeat(64),
    note: '\u2003 ',
  };
  assert.equal(reviewDecisionInputSchema.safeParse(input).success, false);
  assert.equal(reviewDecisionInputSchema.safeParse({ ...input, note: 'a\0b' }).success, false);
  assert.equal(
    reviewDecisionInputSchema.safeParse({ ...input, note: 'x'.repeat(3001) }).success,
    false,
  );
  assert.equal(reviewDecisionInputSchema.parse({ ...input, note: '  Cần sửa  ' }).note, 'Cần sửa');
});
