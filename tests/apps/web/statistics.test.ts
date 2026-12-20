import test from 'node:test';
import assert from 'node:assert/strict';
import { getStatistics } from '../../../apps/web/src/modules/health/statistics-api';
import {
  axisTicks,
  columnPath,
  formatCount,
  formatDate,
  isoDaysAgo,
  labelledIndexes,
  parseFilterDate,
  shortDate,
} from '../../../apps/web/src/modules/health/statistics-format';

type FetchInput = Parameters<typeof fetch>[0];

test('axis ticks start at zero and end on a clean step at or above the maximum', () => {
  assert.deepEqual(axisTicks(0), [0, 1]);
  assert.deepEqual(axisTicks(3), [0, 1, 2, 3]);
  assert.deepEqual(axisTicks(10), [0, 5, 10]);
  assert.deepEqual(axisTicks(37), [0, 10, 20, 30, 40]);
  assert.deepEqual(axisTicks(1234), [0, 500, 1000, 1500]);
  for (const max of [1, 7, 99, 101, 4999, 123456]) {
    const ticks = axisTicks(max);
    assert.equal(ticks[0], 0);
    assert.ok(ticks[ticks.length - 1]! >= max, `top tick for ${max}`);
  }
});

test('columns are square at the baseline with a 4px rounded end; zero draws nothing', () => {
  assert.equal(columnPath(10, 20, 100, 0), '');
  const path = columnPath(10, 20, 100, 50);
  assert.ok(path.startsWith('M10,100 V54 Q10,50 14,50 H26 Q30,50 30,54 V100'));
  // A bar shorter than the radius never overshoots the baseline.
  assert.ok(columnPath(10, 20, 100, 2).includes('V100'));
  assert.ok(!columnPath(10, 20, 100, 2).includes('V102'));
});

test('day labels always include the first and last day and stay sparse', () => {
  assert.deepEqual(labelledIndexes(0), []);
  assert.deepEqual(labelledIndexes(3), [0, 1, 2]);
  const thirty = labelledIndexes(30);
  assert.equal(thirty[0], 0);
  assert.equal(thirty[thirty.length - 1], 29);
  assert.ok(thirty.length <= 7);
});

test('numbers and dates follow Vietnamese conventions (NFR-22)', () => {
  assert.equal(formatCount(1284), '1.284');
  assert.equal(formatCount(1284, true), '1.284');
  assert.match(formatCount(12900, true), /12,9/);
  assert.equal(formatDate('2026-12-06'), '06/12/2026');
  assert.equal(shortDate('2026-12-06'), '06/12');
  assert.equal(isoDaysAgo(0, new Date(2026, 11, 6)), '2026-12-06');
  assert.equal(isoDaysAgo(29, new Date(2026, 11, 6)), '2026-11-07');
});

test('UC-19 uses Vietnamese calendar dates regardless of browser locale and submits ISO', () => {
  assert.equal(parseFilterDate('17/12/2026'), '2026-12-17');
  assert.equal(parseFilterDate('03/04/2026'), '2026-04-03');
  assert.equal(parseFilterDate('29022024'), '2024-02-29');
  for (const iso of ['2026-12-19', '2024-02-29', '2027-01-01']) {
    assert.equal(parseFilterDate(formatDate(iso)), iso);
  }
  for (const invalid of [
    '12/17/2026',
    '31/04/2026',
    '29/02/2025',
    '00/01/2026',
    '01/00/2026',
    '01/01/0000',
    '17/122026',
    '2026-12-17',
    '',
  ]) {
    assert.equal(parseFilterDate(invalid), null, invalid);
  }
});

test('the date range is sent only when chosen', async (t) => {
  const urls: string[] = [];
  t.mock.method(globalThis, 'fetch', async (input: FetchInput) => {
    urls.push(String(input));
    return new Response(JSON.stringify({ data: {} }), { status: 200 });
  });
  await getStatistics({});
  await getStatistics({ from: '2026-11-01', to: '2026-11-30' });
  assert.deepEqual(urls, [
    '/api/v1/health/statistics',
    '/api/v1/health/statistics?from=2026-11-01&to=2026-11-30',
  ]);
});
