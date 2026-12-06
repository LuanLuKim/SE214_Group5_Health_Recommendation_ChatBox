import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiError, sendJson } from '../../../apps/web/src/lib/api';
import {
  applyPlan,
  getTemplates,
  setCompletion,
  updateReminder,
} from '../../../apps/web/src/modules/lifestyle/lifestyle-api';
import {
  EMPTY_DRAFT,
  daysLabel,
  draftErrors,
  formatDate,
  formatDateTime,
  loadProblem,
  percent,
  percentPoints,
} from '../../../apps/web/src/modules/lifestyle/lifestyle-format';

type FetchInput = Parameters<typeof fetch>[0];
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** Answers /api/v1/csrf with a token and every other call with `reply`, recording the rest. */
function mockApi(
  t: { mock: { method: (...args: never[]) => unknown } },
  reply: () => Response,
  calls: { url: string; init: RequestInit | undefined }[],
) {
  (t.mock.method as (o: object, k: string, f: unknown) => unknown)(
    globalThis,
    'fetch',
    async (input: FetchInput, init?: RequestInit) => {
      if (String(input) === '/api/v1/csrf') return json(200, { data: { token: 'tok-1' } });
      calls.push({ url: String(input), init });
      return reply();
    },
  );
}

test('dates use dd/mm/yyyy and times 24h in the reminder time zone', () => {
  assert.equal(formatDate('2026-12-06'), '06/12/2026');
  assert.equal(formatDate('not a date'), 'not a date');
  assert.equal(formatDateTime('2026-12-06T00:30:00Z', 'Asia/Ho_Chi_Minh'), '06/12/2026 07:30');
  assert.equal(formatDateTime('2026-12-06T14:05:00Z', 'Asia/Ho_Chi_Minh'), '06/12/2026 21:05');
});

test('weekday labels and completion rates read naturally', () => {
  assert.equal(daysLabel([7, 1, 2, 3, 4, 5, 6]), 'Mỗi ngày');
  assert.equal(daysLabel([3, 1, 1]), 'T2, T4');
  assert.equal(daysLabel([7]), 'CN');
  assert.equal(percent(0.666), '67%');
  assert.equal(percent(null), '—');
  assert.equal(percentPoints(50), '50%');
  assert.equal(percentPoints(33.33), '33%');
});

test('reminder form flags missing content, bad time and no day before saving', () => {
  assert.deepEqual(draftErrors({ ...EMPTY_DRAFT, content: 'Uống nước' }), {});
  assert.deepEqual(draftErrors({ ...EMPTY_DRAFT, activityId: 'walk' }), {});
  const errors = draftErrors({
    ...EMPTY_DRAFT,
    content: '   ',
    localTime: '25:00',
    daysOfWeek: [],
  });
  assert.ok(errors.content);
  assert.ok(errors.localTime);
  assert.ok(errors.daysOfWeek);
  assert.ok(draftErrors({ ...EMPTY_DRAFT, content: 'a'.repeat(201) }).content);
});

test('load problems point to sign-in, consent or retry', () => {
  assert.equal(loadProblem(new ApiError(401, 'UNAUTHORIZED', 'x', 'r')).kind, 'login');
  const consent = loadProblem(new ApiError(403, 'HEALTH_CONSENT_REQUIRED', 'Cần đồng ý', 'r'));
  assert.deepEqual(consent, { kind: 'consent', message: 'Cần đồng ý' });
  assert.deepEqual(loadProblem(new ApiError(409, 'TEMPLATE_HAS_ALLERGEN', 'Có dị ứng', 'r')), {
    kind: 'error',
    message: 'Có dị ứng',
  });
  assert.equal(loadProblem(new TypeError('fetch failed')).kind, 'error');
});

test('writes fetch a CSRF token and send it back as a header with credentials', async (t) => {
  const calls: { url: string; init: RequestInit | undefined }[] = [];
  mockApi(t, () => json(200, { data: { planId: 'p1' } }), calls);
  const result = await applyPlan('tpl-1');
  assert.equal(result.data.planId, 'p1');
  assert.equal(calls.length, 1);
  const call = calls[0]!;
  assert.equal(call.url, '/api/v1/lifestyle/plan');
  assert.equal(call.init?.method, 'PUT');
  assert.equal(call.init?.credentials, 'include');
  const headers = new Headers(call.init?.headers);
  assert.equal(headers.get('X-XSRF-TOKEN'), 'tok-1');
  assert.equal(headers.get('Content-Type'), 'application/json');
  assert.equal(call.init?.body, JSON.stringify({ templateId: 'tpl-1' }));
});

test('completion toggles map to PUT and DELETE; ids are encoded; no body without input', async (t) => {
  const calls: { url: string; init: RequestInit | undefined }[] = [];
  mockApi(t, () => json(200, { data: {} }), calls);
  await setCompletion('a/b', '2026-12-06', true);
  await setCompletion('walk', '2026-12-06', false);
  await updateReminder('r 1', { enabled: false });
  assert.deepEqual(
    calls.map((call) => [call.url, call.init?.method, call.init?.body]),
    [
      ['/api/v1/lifestyle/completions/a%2Fb/2026-12-06', 'PUT', undefined],
      ['/api/v1/lifestyle/completions/walk/2026-12-06', 'DELETE', undefined],
      ['/api/v1/lifestyle/reminders/r%201', 'PATCH', JSON.stringify({ enabled: false })],
    ],
  );
});

test('a failed write throws ApiError with the server message, never a success', async (t) => {
  mockApi(
    t,
    () =>
      json(409, {
        error: { code: 'TEMPLATE_HAS_ALLERGEN', message: 'Mẫu có dị ứng.', requestId: 'req-1' },
      }),
    [],
  );
  await assert.rejects(
    sendJson('PUT', '/api/v1/lifestyle/plan', { templateId: 'x' }),
    (error: unknown) =>
      error instanceof ApiError &&
      error.status === 409 &&
      error.code === 'TEMPLATE_HAS_ALLERGEN' &&
      error.message === 'Mẫu có dị ứng.' &&
      error.requestId === 'req-1',
  );
});

test('template list adds the goal filter only when chosen', async (t) => {
  const urls: string[] = [];
  t.mock.method(globalThis, 'fetch', async (input: FetchInput) => {
    urls.push(String(input));
    return json(200, { data: { goal: null, profileMissing: false, templates: [], message: null } });
  });
  await getTemplates('');
  await getTemplates('SLEEP');
  assert.deepEqual(urls, ['/api/v1/lifestyle/templates', '/api/v1/lifestyle/templates?goal=SLEEP']);
});
