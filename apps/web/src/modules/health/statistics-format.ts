/** Pure helpers for the UC-19 charts: axis ticks, bar geometry, Vietnamese number and date text. */

const numberFormat = new Intl.NumberFormat('vi-VN');

/** Full numbers below 10 000 (1.284), compact above (12,9 N) - one style per axis. */
export function formatCount(value: number, compact = false): string {
  if (!compact || Math.abs(value) < 10_000) return numberFormat.format(value);
  return new Intl.NumberFormat('vi-VN', { notation: 'compact', maximumFractionDigits: 1 }).format(
    value,
  );
}

/** `yyyy-mm-dd` → `dd/mm/yyyy` (NFR-22). */
export function formatDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : value;
}

/** Accept dd/mm/yyyy or eight digits from a phone keypad. Reject calendar rollover. */
export function parseFilterDate(value: string): string | null {
  const match = /^(\d{2})(\/?)(\d{2})\2(\d{4})$/.exec(value);
  if (!match || match[4] === '0000') return null;
  const iso = `${match[4]}-${match[3]}-${match[1]}`;
  const date = new Date(iso);
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(iso) ? iso : null;
}

/** `yyyy-mm-dd` → `dd/mm`, for axis labels. */
export const shortDate = (value: string) => formatDate(value).slice(0, 5);

/** Clean axis: the top tick is a 1/2/5 × 10ⁿ step multiple at or above the data maximum. */
export function axisTicks(max: number, count = 4): number[] {
  if (max <= 0) return [0, 1];
  const rough = max / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  // Counts are whole numbers, so the step never goes below 1.
  const step = Math.max(
    1,
    [1, 2, 5, 10].map((m) => m * power).find((candidate) => candidate >= rough) ?? 10 * power,
  );
  const top = Math.max(step, Math.ceil(max / step) * step);
  const ticks: number[] = [];
  for (let value = 0; value <= top + step / 2; value += step) ticks.push(Math.round(value));
  return ticks;
}

/**
 * SVG path for one column: square at the baseline, 4px rounded data end (or smaller when the bar
 * is shorter than the radius). A zero value draws nothing.
 */
export function columnPath(x: number, width: number, baseline: number, height: number): string {
  if (height <= 0) return '';
  const r = Math.min(4, width / 2, height);
  const top = baseline - height;
  return [
    `M${x},${baseline}`,
    `V${top + r}`,
    `Q${x},${top} ${x + r},${top}`,
    `H${x + width - r}`,
    `Q${x + width},${top} ${x + width},${top + r}`,
    `V${baseline}`,
    'Z',
  ].join(' ');
}

/** Which day labels fit under the axis: always the first and last, others evenly when room allows. */
export function labelledIndexes(days: number, maxLabels = 7): number[] {
  if (days <= 0) return [];
  if (days <= maxLabels) return Array.from({ length: days }, (_, index) => index);
  const step = Math.ceil((days - 1) / (maxLabels - 1));
  const indexes: number[] = [];
  for (let index = 0; index < days - 1; index += step) indexes.push(index);
  if (days - 1 - indexes[indexes.length - 1]! < step / 2) indexes.pop();
  indexes.push(days - 1);
  return indexes;
}

/** Local calendar date `yyyy-mm-dd`, `days` before today (0 = today). */
export function isoDaysAgo(days: number, today = new Date()): string {
  const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - days);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
