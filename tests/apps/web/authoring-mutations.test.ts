import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DraftSaveSession,
  mutationError,
} from '../../../apps/web/src/modules/knowledge/authoring-mutations';
import { ApiError } from '../../../apps/web/src/lib/api';
import {
  deleteAuthoringContent,
  submitAuthoringArticle,
  submitAuthoringTemplate,
} from '../../../apps/web/src/modules/knowledge/authoring-api';

test('submit retries reuse a saved draft and changed input PATCHes the same id', async () => {
  const session = new DraftSaveSession<{ id: string; reviewStatus: string }, { title: string }>();
  const calls: string[] = [],
    signal = new AbortController().signal;
  const handlers = {
    save: async (id: string | undefined) => {
      calls.push(id ? `PATCH ${id}` : 'POST');
      return { data: { id: 'saved-id', reviewStatus: 'DRAFT' } };
    },
    submit: async (id: string) => {
      calls.push(`SUBMIT ${id}`);
      throw new ApiError(503, 'UNAVAILABLE', 'Try again', 'test');
    },
  };
  await assert.rejects(session.run({ title: 'A' }, true, handlers, signal, () => {}));
  assert.equal(session.id, 'saved-id');
  assert.equal(session.stage, 'submit');
  await assert.rejects(session.run({ title: 'A' }, true, handlers, signal, () => {}));
  await assert.rejects(session.run({ title: 'B' }, true, handlers, signal, () => {}));
  assert.deepEqual(calls, [
    'POST',
    'SUBMIT saved-id',
    'SUBMIT saved-id',
    'PATCH saved-id',
    'SUBMIT saved-id',
  ]);
});

test('a failed save never submits and a save-only request always contacts the server', async () => {
  const session = new DraftSaveSession<{ id: string; reviewStatus: string }, string>('existing');
  const signal = new AbortController().signal;
  let submits = 0,
    saves = 0;
  const handlers = {
    save: async () => {
      saves++;
      throw new Error('save failed');
    },
    submit: async () => {
      submits++;
      return { data: { id: 'existing', reviewStatus: 'PENDING_REVIEW' } };
    },
  };
  await assert.rejects(session.run('A', true, handlers, signal, () => {}));
  assert.equal(submits, 0);
  const success = {
    ...handlers,
    save: async () => {
      saves++;
      return { data: { id: 'existing', reviewStatus: 'DRAFT' } };
    },
  };
  await session.run('A', false, success, signal, () => {});
  await session.run('A', false, success, signal, () => {});
  assert.equal(saves, 3);
});

test('submit requires a server pending status and respects cancellation between requests', async () => {
  const session = new DraftSaveSession<{ id: string; reviewStatus: string }, string>();
  const controller = new AbortController();
  let submits = 0;
  const handlers = {
    save: async () => ({ data: { id: 'x', reviewStatus: 'DRAFT' } }),
    submit: async () => {
      submits++;
      return { data: { id: 'x', reviewStatus: 'DRAFT' } };
    },
  };
  await assert.rejects(session.run('x', true, handlers, controller.signal, () => {}));
  controller.abort();
  await assert.rejects(session.run('x', true, handlers, controller.signal, () => {}));
  assert.equal(submits, 1);
});

test('submit and delete use empty bodies, fresh CSRF, encoded ids and accept 204', async (t) => {
  const calls: { path: string; method: string; body: unknown }[] = [];
  t.mock.method(
    globalThis,
    'fetch',
    async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
      const path = new URL(String(input), 'http://localhost').pathname;
      calls.push({ path, method: init?.method ?? 'GET', body: init?.body });
      assert.equal(init?.credentials, 'include');
      if (path.endsWith('/csrf')) return Response.json({ data: { token: 'csrf-test' } });
      assert.equal(new Headers(init?.headers).get('X-XSRF-TOKEN'), 'csrf-test');
      if (init?.method === 'DELETE') {
        assert.equal(init.body, undefined);
        return new Response(null, { status: 204 });
      }
      assert.equal(init?.body, '{}');
      return Response.json({ data: { id: 'x', reviewStatus: 'PENDING_REVIEW' } });
    },
  );
  await submitAuthoringArticle('id/?');
  await submitAuthoringTemplate('id/?');
  await deleteAuthoringContent('article', 'id/?');
  await deleteAuthoringContent('template', 'id/?');
  assert.equal(calls.filter((call) => call.path.endsWith('/csrf')).length, 4);
  assert.ok(calls.some((call) => call.path === '/api/v1/knowledge/templates/id%2F%3F/submit'));
  assert.ok(
    calls.some(
      (call) => call.method === 'DELETE' && call.path === '/api/v1/knowledge/articles/id%2F%3F',
    ),
  );
});

test('conflicts, denied access and unknown results block repeats; transient errors allow explicit retry', () => {
  for (const [status, code] of [
    [409, 'CONTENT_CHANGED'],
    [409, 'CONTENT_NOT_EDITABLE'],
    [409, 'CONTENT_NOT_SUBMITTABLE'],
    [409, 'TEMPLATE_IN_USE'],
    [401, 'UNAUTHORIZED'],
    [403, 'ACCESS_DENIED'],
    [404, 'NOT_FOUND'],
  ] as const) {
    assert.equal(mutationError(new ApiError(status, code, 'test', 'request')).blocked, true);
  }
  assert.equal(mutationError(new ApiError(403, 'CSRF_INVALID', 'test', 'request')).blocked, false);
  assert.equal(mutationError(new ApiError(503, 'UNAVAILABLE', 'test', 'request')).blocked, false);
  assert.equal(mutationError(new Error('private transport details')).blocked, true);
  assert.ok(
    !mutationError(new Error('private transport details')).message.includes(
      'private transport details',
    ),
  );
});
