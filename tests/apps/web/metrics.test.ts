import test from 'node:test';
import assert from 'node:assert/strict';
import type { HealthMetricsView, HealthMetricStat } from '@health/contracts';
import { ApiError } from '../../../apps/web/src/lib/api';
import {
  getMetrics,
  saveMetric,
  saveMetricSafely,
} from '../../../apps/web/src/modules/health/metrics-api';
import {
  changeText,
  emptyMetricDraft,
  formatDecimal,
  formatMetric,
  insightLabel,
  isRealDate,
  METRIC_SAVE_UNSURE_MESSAGE,
  metricErrors,
  metricIsStored,
  metricSaveFailedText,
  metricsProblem,
  niceRange,
  toMetricInput,
  todayIso,
  windowDates,
  type MetricDraft,
} from '../../../apps/web/src/modules/health/metrics-format';

type FetchInput = Parameters<typeof fetch>[0];
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const TODAY = '2026-12-12';
const valid: MetricDraft = { date: TODAY, weightKg: '65', sleepHours: '7' };

test('a new entry starts on today with empty values', () => {
  assert.deepEqual(emptyMetricDraft(new Date(2026, 11, 12)), {
    date: '2026-12-12',
    weightKg: '',
    sleepHours: '',
  });
  assert.equal(todayIso(new Date(2026, 0, 5)), '2026-01-05');
});

test('weight and sleep for today are valid and become the PUT body (TC-05-01)', () => {
  assert.deepEqual(metricErrors(valid, TODAY), {});
  assert.deepEqual(toMetricInput(valid, TODAY), {
    date: TODAY,
    body: { weightKg: 65, sleepHours: 7 },
  });
  assert.deepEqual(toMetricInput({ ...valid, weightKg: '65,5', sleepHours: '6,5' }, TODAY)?.body, {
    weightKg: 65.5,
    sleepHours: 6.5,
  });
});

test('a blank box is left out of the body so the server keeps the stored value (TC-05-02)', () => {
  assert.deepEqual(toMetricInput({ ...valid, sleepHours: '  ' }, TODAY)?.body, { weightKg: 65 });
  assert.deepEqual(toMetricInput({ ...valid, weightKg: '' }, TODAY)?.body, { sleepHours: 7 });
  // Zero hours of sleep is a real value, not "blank".
  assert.deepEqual(toMetricInput({ ...valid, weightKg: '', sleepHours: '0' }, TODAY)?.body, {
    sleepHours: 0,
  });
});

test('tomorrow, 30 hours of sleep and a negative weight are each reported on their own field (TC-05-03)', () => {
  const errors = metricErrors({ date: '2026-12-13', weightKg: '-5', sleepHours: '30' }, TODAY);
  assert.deepEqual(Object.keys(errors).sort(), ['date', 'sleepHours', 'weightKg']);
  assert.match(errors.date!, /tương lai/);
  assert.match(errors.weightKg!, /20.*300 kg/);
  assert.match(errors.sleepHours!, /0.*24 giờ/);
  assert.equal(
    toMetricInput({ date: '2026-12-13', weightKg: '-5', sleepHours: '30' }, TODAY),
    null,
  );
});

test('limits are inclusive and at least one value is required', () => {
  assert.deepEqual(metricErrors({ ...valid, weightKg: '20', sleepHours: '0' }, TODAY), {});
  assert.deepEqual(metricErrors({ ...valid, weightKg: '300', sleepHours: '24' }, TODAY), {});
  assert.ok(metricErrors({ ...valid, weightKg: '19,9' }, TODAY).weightKg);
  assert.ok(metricErrors({ ...valid, weightKg: '300,1' }, TODAY).weightKg);
  assert.ok(metricErrors({ ...valid, sleepHours: '24,1' }, TODAY).sleepHours);
  assert.ok(metricErrors({ ...valid, weightKg: 'abc' }, TODAY).weightKg);
  const none = metricErrors({ ...valid, weightKg: '', sleepHours: ' ' }, TODAY);
  assert.deepEqual(Object.keys(none), ['values']);
});

test('the date must be a real calendar day, and error text never repeats what was typed', () => {
  assert.equal(isRealDate('2026-12-12'), true);
  assert.equal(isRealDate('2028-02-29'), true);
  for (const bad of ['', '2026-02-30', '2027-02-29', '12/12/2026', '2026-13-01', 'hôm nay']) {
    assert.equal(isRealDate(bad), false, bad);
  }
  assert.ok(metricErrors({ ...valid, date: '' }, TODAY).date);
  const errors = metricErrors({ ...valid, weightKg: '98765', sleepHours: '4242' }, TODAY);
  assert.doesNotMatch(errors.weightKg!, /98765/);
  assert.doesNotMatch(errors.sleepHours!, /4242/);
});

test('the chart window lists every day from `from` to `to`, across month and leap boundaries', () => {
  assert.equal(windowDates('2026-12-06', '2026-12-12').length, 7);
  assert.equal(windowDates('2026-11-13', '2026-12-12').length, 30);
  assert.deepEqual(windowDates('2028-02-28', '2028-03-01'), [
    '2028-02-28',
    '2028-02-29',
    '2028-03-01',
  ]);
  assert.deepEqual(windowDates('2026-12-12', '2026-12-12'), ['2026-12-12']);
  assert.deepEqual(windowDates('2026-12-12', '2026-12-06'), []);
  assert.deepEqual(windowDates('nope', '2026-12-12'), []);
});

test('the value axis is clean and never has zero height', () => {
  const weights = niceRange(64.2, 66.8);
  assert.ok(weights.lo <= 64.2 && weights.hi >= 66.8);
  assert.ok(weights.ticks.length >= 2);
  assert.deepEqual(
    weights.ticks,
    [...weights.ticks].sort((a, b) => a - b),
  );
  const flat = niceRange(65, 65);
  assert.ok(flat.hi > flat.lo);
  assert.ok(flat.lo <= 65 && flat.hi >= 65);
  assert.deepEqual(niceRange(50, 90).ticks, [50, 60, 70, 80, 90]);
});

test('numbers use a decimal comma with one decimal, and a missing value is a dash', () => {
  assert.equal(formatDecimal(22.49), '22,5');
  assert.equal(formatDecimal(7), '7');
  assert.equal(formatMetric(65.5, 'kg'), '65,5 kg');
  assert.equal(formatMetric(null, 'kg'), '—');
});

test('weight change is written as a word, never only as a sign or a colour', () => {
  const base: HealthMetricStat = { unit: 'kg', count: 3, average: 65, min: 64, max: 66 };
  const stat = (change?: number): HealthMetricStat =>
    change === undefined ? base : { ...base, change };
  assert.equal(changeText(stat(1.2)), 'tăng 1,2 kg');
  assert.equal(changeText(stat(-0.5)), 'giảm 0,5 kg');
  assert.equal(changeText(stat(0)), 'không đổi');
  assert.equal(changeText(stat(0.04)), 'không đổi');
  assert.equal(changeText(stat(undefined)), '—');
  assert.equal(changeText(null), '—');
});

test('every insight carries a text label as well as its symbol (TC-05-05)', () => {
  assert.equal(insightLabel('WARNING'), 'Lưu ý');
  assert.equal(insightLabel('INFO'), 'Thông tin');
});

test('failed requests map to a next step', () => {
  assert.equal(metricsProblem(new ApiError(401, undefined, 'x', undefined)).kind, 'login');
  assert.deepEqual(
    metricsProblem(new ApiError(403, 'HEALTH_CONSENT_REQUIRED', 'Cần đồng ý', 'r1')),
    { kind: 'consent', message: 'Cần đồng ý' },
  );
  assert.deepEqual(
    metricsProblem(new ApiError(400, 'HEALTH_METRICS_INVALID', 'Giờ ngủ không hợp lệ', 'r2')),
    { kind: 'invalid', message: 'Giờ ngủ không hợp lệ' },
  );
  assert.deepEqual(
    metricsProblem(new ApiError(500, 'HEALTH_METRICS_READ_FAILED', 'Thử lại sau', 'r3')),
    { kind: 'error', message: 'Thử lại sau' },
  );
  assert.match(metricsProblem(new TypeError('Failed to fetch')).message, /máy chủ/);
});

test('reading asks for the chosen period', async (t) => {
  const urls: string[] = [];
  t.mock.method(globalThis, 'fetch', async (input: FetchInput) => {
    urls.push(String(input));
    return json(200, { data: { period: 'month', points: [] } });
  });
  await getMetrics('week');
  await getMetrics('month');
  assert.deepEqual(urls, [
    '/api/v1/health/metrics?period=week',
    '/api/v1/health/metrics?period=month',
  ]);
});

test('saving sends a CSRF-protected PUT for that date with only the filled metrics', async (t) => {
  const calls: { url: string; init: RequestInit | undefined }[] = [];
  const saved = { date: TODAY, weightKg: 65, sleepHours: 7 };
  t.mock.method(globalThis, 'fetch', async (input: FetchInput, init?: RequestInit) => {
    if (String(input) === '/api/v1/csrf') return json(200, { data: { token: 'tok-5' } });
    calls.push({ url: String(input), init });
    return json(200, { data: saved });
  });
  const entry = toMetricInput({ ...valid, sleepHours: '' }, TODAY)!;
  const { data } = await saveMetric(entry.date, entry.body);
  assert.deepEqual(data, saved);
  assert.equal(calls.length, 1);
  assert.equal(calls[0]!.url, '/api/v1/health/metrics/2026-12-12');
  assert.equal(calls[0]!.init?.method, 'PUT');
  assert.equal((calls[0]!.init?.headers as Record<string, string>)['X-XSRF-TOKEN'], 'tok-5');
  assert.deepEqual(JSON.parse(String(calls[0]!.init?.body)), { weightKg: 65 });
});

test('a rejected save throws, so the screen never reports "saved" (NFR-04)', async (t) => {
  t.mock.method(globalThis, 'fetch', async (input: FetchInput) => {
    if (String(input) === '/api/v1/csrf') return json(200, { data: { token: 'tok-5' } });
    return json(400, {
      error: { code: 'HEALTH_METRICS_INVALID', message: 'Giờ ngủ không hợp lệ', requestId: 'r9' },
    });
  });
  await assert.rejects(saveMetric(TODAY, { sleepHours: 7 }), (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.status, 400);
    assert.equal(error.code, 'HEALTH_METRICS_INVALID');
    return true;
  });
});

// ---- Slow PUT and 401/403 for UC-05 (same rules as the profile form) ----

const timeoutError = () => new DOMException('The operation timed out.', 'TimeoutError');
const view = (points: HealthMetricsView['points']): HealthMetricsView =>
  ({ period: 'month', from: '2026-11-13', to: TODAY, points }) as HealthMetricsView;

test('every 401/403 and a browser timeout map to their own next step', () => {
  const cases: [unknown, string][] = [
    [new ApiError(401, 'SESSION_INVALID', 'Hết phiên', 'r'), 'login'],
    [new ApiError(403, 'CSRF_INVALID', 'Token hết hạn', 'r'), 'login'],
    [new ApiError(403, 'HEALTH_CONSENT_REQUIRED', 'Cần đồng ý', 'r'), 'consent'],
    [new ApiError(403, 'ACCESS_DENIED', 'Không có quyền', 'r'), 'denied'],
    [new ApiError(400, 'HEALTH_METRICS_INVALID', 'Sai giá trị', 'r'), 'invalid'],
    [timeoutError(), 'timeout'],
    [new TypeError('Failed to fetch'), 'error'],
  ];
  for (const [error, kind] of cases) assert.equal(metricsProblem(error).kind, kind);
});

test('after 401/403 the notice says the typed values are kept; other errors do not claim it', () => {
  assert.match(metricSaveFailedText({ kind: 'login', message: 'Hết phiên.' }), /nhập vẫn được giữ/);
  assert.match(
    metricSaveFailedText({ kind: 'consent', message: 'Cần đồng ý.' }),
    /nhập vẫn được giữ/,
  );
  assert.doesNotMatch(metricSaveFailedText({ kind: 'denied', message: 'Không có quyền.' }), /giữ/);
  assert.match(METRIC_SAVE_UNSURE_MESSAGE, /chưa biết chỉ số đã được lưu hay chưa/);
});

test('the server holds a day when every value that was sent matches', () => {
  const points = [{ date: TODAY, weightKg: 65, sleepHours: 7 }];
  assert.equal(metricIsStored(view(points), TODAY, { weightKg: 65, sleepHours: 7 }), true);
  assert.equal(metricIsStored(view(points), TODAY, { weightKg: 65 }), true);
  assert.equal(metricIsStored(view(points), TODAY, { sleepHours: 0 }), false);
  assert.equal(metricIsStored(view(points), TODAY, { weightKg: 66 }), false);
  assert.equal(metricIsStored(view(points), '2026-12-11', { weightKg: 65 }), false);
  assert.equal(metricIsStored(view([]), TODAY, { weightKg: 65 }), false);
});

test('a slow save the browser gave up on is confirmed by reading the month back', async () => {
  let asked = '';
  const outcome = await saveMetricSafely(
    TODAY,
    { weightKg: 65, sleepHours: 7 },
    async () => {
      throw timeoutError();
    },
    async (period) => {
      asked = period;
      return { data: view([{ date: TODAY, weightKg: 65, sleepHours: 7 }]) };
    },
  );
  assert.deepEqual(outcome, { kind: 'saved' });
  assert.equal(asked, 'month');
});

test('a timed-out save the server never applied is reported as not sure, not as saved', async () => {
  const hang = async () => {
    throw timeoutError();
  };
  assert.deepEqual(
    await saveMetricSafely(TODAY, { weightKg: 65 }, hang, async () => ({ data: view([]) })),
    { kind: 'unsure' },
  );
  assert.deepEqual(
    await saveMetricSafely(TODAY, { weightKg: 65 }, hang, async () => {
      throw timeoutError();
    }),
    { kind: 'unsure' },
  );
});

test('401, 403 and invalid values fail without reading anything back', async () => {
  for (const error of [
    new ApiError(401, 'SESSION_INVALID', 'Hết phiên', 'r'),
    new ApiError(403, 'CSRF_INVALID', 'Token hết hạn', 'r'),
    new ApiError(403, 'HEALTH_CONSENT_REQUIRED', 'Cần đồng ý', 'r'),
    new ApiError(400, 'HEALTH_METRICS_INVALID', 'Sai giá trị', 'r'),
  ]) {
    let reads = 0;
    const outcome = await saveMetricSafely(
      TODAY,
      { weightKg: 65 },
      async () => {
        throw error;
      },
      async () => {
        reads += 1;
        return { data: view([]) };
      },
    );
    assert.equal(outcome.kind, 'failed', String(error.code));
    assert.equal(reads, 0, String(error.code));
  }
});

test('a confirmed save is reported as saved', async () => {
  assert.deepEqual(
    await saveMetricSafely(
      TODAY,
      { weightKg: 65 },
      async () => ({ data: { date: TODAY, weightKg: 65, sleepHours: null } }),
      async () => {
        throw new Error('must not read');
      },
    ),
    { kind: 'saved' },
  );
});
