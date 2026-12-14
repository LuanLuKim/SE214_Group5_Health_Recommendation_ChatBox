import assert from 'node:assert/strict';
import test from 'node:test';
import { getReviewQueue } from '../../../apps/web/src/modules/knowledge/review-api';
import { reviewError, reviewTime } from '../../../apps/web/src/modules/knowledge/review-state';
import { ApiError } from '../../../apps/web/src/lib/api';
import { requiredBackOfficeRole, resolveView } from '../../../apps/web/src/routes';

test('review route requires the expert workspace and does not grant admin access', () => {
  assert.equal(resolveView('#expert/review'), 'expert-review');
  assert.equal(requiredBackOfficeRole('expert-review'), 'CONTENT_EXPERT');
});

test('queue client preserves server pagination and sends the selected type with session credentials', async (t) => {
  const payload = {
    data: [],
    meta: { status: 'DATABASE_RESULTS', total: 47, limit: 20, offset: 20, totalPages: 3 },
  };
  t.mock.method(
    globalThis,
    'fetch',
    async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
      const url = new URL(String(input), 'http://localhost');
      assert.equal(url.pathname, '/api/v1/knowledge/reviews');
      assert.deepEqual(Object.fromEntries(url.searchParams), {
        subjectType: 'CHUNK',
        limit: '20',
        offset: '20',
      });
      assert.equal(init?.credentials, 'include');
      return Response.json(payload);
    },
  );
  assert.deepEqual(await getReviewQueue({ subjectType: 'CHUNK', limit: 20, offset: 20 }), payload);
});

test('all-types request omits subjectType and uses the contract defaults', async (t) => {
  t.mock.method(globalThis, 'fetch', async (input: Parameters<typeof fetch>[0]) => {
    assert.deepEqual(Object.fromEntries(new URL(String(input), 'http://localhost').searchParams), {
      limit: '20',
      offset: '0',
    });
    return Response.json({ data: [] });
  });
  await getReviewQueue();
});

test('permission and service errors have separate user messages without internal details', () => {
  assert.match(
    reviewError(new ApiError(403, 'FORBIDDEN', 'internal', undefined)),
    /không có quyền/,
  );
  assert.match(reviewError(new ApiError(401, 'UNAUTHORIZED', 'internal', undefined)), /đăng nhập/);
  assert.match(reviewError(new Error('internal')), /thử lại/);
  assert.equal(reviewTime(null), 'Chưa có thông tin');
  assert.equal(reviewTime('invalid'), 'Chưa có thông tin');
  assert.match(reviewTime('2026-12-13T08:05:00Z'), /13\/12\/2026/);
});
