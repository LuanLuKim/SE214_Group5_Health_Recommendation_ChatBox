import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getReviewFeedback,
  resolveReviewFeedback,
} from '../../../apps/web/src/modules/knowledge/feedback-api';
import {
  defaultFeedbackFilters,
  feedbackQuery,
} from '../../../apps/web/src/modules/knowledge/feedback-state';
import { reviewFeedbackSchema } from '@health/contracts';

test('feedback client sends exact reason, explicit status, time boundaries and server paging', async (t) => {
  const query = {
    status: 'RESOLVED' as const,
    reason: '  [TEST] 50%_ & +  ',
    from: '2026-12-13T17:00:00.000Z',
    to: '2026-12-14T17:00:00.000Z',
    limit: 20,
    offset: 20,
  };
  const payload = { data: [], meta: { status: 'DATABASE_RESULTS', total: 0, totalPages: 0 } };
  t.mock.method(
    globalThis,
    'fetch',
    async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
      const url = new URL(String(input), 'http://localhost');
      assert.equal(url.pathname, '/api/v1/knowledge/feedback');
      assert.deepEqual(Object.fromEntries(url.searchParams), {
        status: 'RESOLVED',
        limit: '20',
        offset: '20',
        reason: '[TEST] 50%_ & +',
        from: query.from,
        to: query.to,
      });
      assert.equal(init?.credentials, 'include');
      return Response.json(payload);
    },
  );
  assert.deepEqual(await getReviewFeedback(query), payload);
});
test('empty filters preserve OPEN default and do not invent a reason catalogue', () => {
  assert.deepEqual(feedbackQuery(defaultFeedbackFilters), { status: 'OPEN' });
  assert.throws(() => feedbackQuery({ ...defaultFeedbackFilters, reason: 'bad\0reason' }));
  assert.throws(() => feedbackQuery({ ...defaultFeedbackFilters, reason: 'x'.repeat(201) }));
});
test('time filters convert local times to ISO and reject reversed, equal and invalid dates', () => {
  const query = feedbackQuery({
    ...defaultFeedbackFilters,
    from: '2026-12-14T08:00',
    to: '2026-12-14T09:00',
  });
  assert.equal(query.from, new Date('2026-12-14T08:00').toISOString());
  assert.equal(query.to, new Date('2026-12-14T09:00').toISOString());
  for (const [from, to] of [
    ['2026-12-14T09:00', '2026-12-14T08:00'],
    ['2026-12-14T08:00', '2026-12-14T08:00'],
    ['0000-01-01T00:00', ''],
    ['2026-02-30T00:00', ''],
  ])
    assert.throws(() => feedbackQuery({ ...defaultFeedbackFilters, from: from!, to: to! }));
});
test('resolution PATCH sends only action note and status, uses CSRF, never forwards identities', async (t) => {
  let writes = 0;
  t.mock.method(
    globalThis,
    'fetch',
    async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
      if (String(input).endsWith('/csrf')) return Response.json({ data: { token: 'test-csrf' } });
      writes++;
      assert.equal(init?.method, 'PATCH');
      assert.equal(new Headers(init?.headers).get('X-XSRF-TOKEN'), 'test-csrf');
      assert.deepEqual(JSON.parse(String(init?.body)), {
        status: 'RESOLVED',
        note: '[TEST] Nguyên nhân và hướng xử lý',
      });
      return Response.json({ data: {} });
    },
  );
  await resolveReviewFeedback('id', {
    status: 'RESOLVED',
    note: '[TEST] Nguyên nhân và hướng xử lý',
    userId: 'private',
  } as Parameters<typeof resolveReviewFeedback>[1]);
  assert.equal(writes, 1);
});
test('anonymous response validation rejects identity fields and partial opt-in pairs', () => {
  const feedback = {
    id: '00000000-0000-4000-8000-000000000001',
    reason: '[TEST]',
    note: '',
    sharedQuestion: null,
    sharedAnswer: null,
    status: 'OPEN',
    createdAt: '2026-12-14T00:00:00Z',
    resolvedAt: null,
  };
  assert.equal(reviewFeedbackSchema.safeParse(feedback).success, true);
  assert.equal(reviewFeedbackSchema.safeParse({ ...feedback, userId: 'private' }).success, false);
  assert.equal(
    reviewFeedbackSchema.safeParse({ ...feedback, sharedQuestion: 'not-paired' }).success,
    false,
  );
});
