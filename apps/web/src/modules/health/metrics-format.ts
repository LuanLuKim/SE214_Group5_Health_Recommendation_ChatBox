import type {
  HealthMetricInput,
  HealthMetricInsight,
  HealthMetricStat,
  HealthMetricsPeriod,
  HealthMetricsView,
} from '@health/contracts';
import { ApiError } from '../../lib/api';
import { isTimeout, parseNumber } from './profile-form';
import { isoDaysAgo } from './statistics-format';

/**
 * UC-05 helpers: entry validation, chart axes and Vietnamese number text. The client checks the
 * API limits only to answer faster (A1); the server checks them again and owns every statistic.
 */

export const PERIODS: { value: HealthMetricsPeriod; label: string }[] = [
  { value: 'week', label: 'Tuần (7 ngày)' },
  { value: 'month', label: 'Tháng (30 ngày)' },
];

export const METRIC_LIMITS = {
  weightKg: { min: 20, max: 300 },
  sleepHours: { min: 0, max: 24 },
} as const;

export type MetricField = 'date' | 'weightKg' | 'sleepHours' | 'values';
export const METRIC_FIELD_ORDER: MetricField[] = ['date', 'weightKg', 'sleepHours', 'values'];

export interface MetricDraft {
  date: string;
  weightKg: string;
  sleepHours: string;
}

export const todayIso = (now = new Date()) => isoDaysAgo(0, now);

export const emptyMetricDraft = (now = new Date()): MetricDraft => ({
  date: todayIso(now),
  weightKg: '',
  sleepHours: '',
});

/** A real calendar date written `yyyy-mm-dd` (rejects 2026-02-30). */
export function isRealDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

/** Client-side check before saving (A1). Messages name the field, never echo the typed value. */
export function metricErrors(
  draft: MetricDraft,
  today = todayIso(),
): Partial<Record<MetricField, string>> {
  const errors: Partial<Record<MetricField, string>> = {};
  const { weightKg, sleepHours } = METRIC_LIMITS;

  if (!isRealDate(draft.date)) errors.date = 'Chọn ngày ghi nhận.';
  else if (draft.date > today) errors.date = 'Không thể ghi chỉ số cho ngày trong tương lai.';

  const weightText = draft.weightKg.trim();
  const sleepText = draft.sleepHours.trim();
  if (weightText) {
    const weight = parseNumber(weightText);
    if (weight === null) errors.weightKg = 'Cân nặng phải là một số, ví dụ 65.';
    else if (weight < weightKg.min || weight > weightKg.max)
      errors.weightKg = `Cân nặng phải từ ${weightKg.min} đến ${weightKg.max} kg.`;
  }
  if (sleepText) {
    const sleep = parseNumber(sleepText);
    if (sleep === null) errors.sleepHours = 'Giờ ngủ phải là một số, ví dụ 7.';
    else if (sleep < sleepHours.min || sleep > sleepHours.max)
      errors.sleepHours = `Giờ ngủ phải từ ${sleepHours.min} đến ${sleepHours.max} giờ.`;
  }
  if (!weightText && !sleepText) errors.values = 'Nhập cân nặng hoặc giờ ngủ (ít nhất một).';
  return errors;
}

/** The PUT target and body, or null while the draft has errors. Blank boxes are left out so the
 *  server keeps the value it already stores for that day. */
export function toMetricInput(
  draft: MetricDraft,
  today = todayIso(),
): { date: string; body: HealthMetricInput } | null {
  if (Object.keys(metricErrors(draft, today)).length > 0) return null;
  const body: HealthMetricInput = {};
  const weight = parseNumber(draft.weightKg);
  const sleep = parseNumber(draft.sleepHours);
  if (weight !== null) body.weightKg = weight;
  if (sleep !== null) body.sleepHours = sleep;
  return { date: draft.date, body };
}

/** Every day from `from` to `to` inclusive: the x axis of both charts. */
export function windowDates(from: string, to: string): string[] {
  if (!isRealDate(from) || !isRealDate(to) || from > to) return [];
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  const days: string[] = [];
  for (let time = start; time <= end && days.length < 400; time += 86_400_000) {
    days.push(new Date(time).toISOString().slice(0, 10));
  }
  return days;
}

const round2 = (value: number) => Math.round(value * 100) / 100;

/** A clean value axis around the data: steps of 1, 2 or 5 × 10ⁿ, never a zero-height range. */
export function niceRange(min: number, max: number, count = 4) {
  const span = max - min;
  const rough = (span > 0 ? span : 2) / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((m) => m * power).find((c) => c >= rough) ?? 10 * power;
  const lo = Math.floor(min / step) * step;
  let hi = Math.ceil(max / step) * step;
  if (hi <= lo) hi = lo + step;
  const ticks: number[] = [];
  for (let value = lo; value <= hi + step / 2; value += step) ticks.push(round2(value));
  return { lo: round2(lo), hi: round2(hi), ticks };
}

const decimalFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });

/** `22.49` → `22,5`; whole numbers stay whole. */
export const formatDecimal = (value: number) => decimalFormat.format(value);

export const formatMetric = (value: number | null, unit: string) =>
  value === null ? '—' : `${formatDecimal(value)} ${unit}`;

/** Weight change in words, so the direction never depends on a sign or a colour. */
export function changeText(stat: HealthMetricStat | null | undefined): string {
  if (!stat || stat.change === undefined) return '—';
  if (Math.abs(stat.change) < 0.05) return 'không đổi';
  const amount = `${formatDecimal(Math.abs(stat.change))} ${stat.unit}`;
  return stat.change > 0 ? `tăng ${amount}` : `giảm ${amount}`;
}

/** Text label for an insight: the symbol is only a hint, the word carries the meaning. */
export const insightLabel = (severity: HealthMetricInsight['severity']) =>
  severity === 'WARNING' ? 'Lưu ý' : 'Thông tin';

export type MetricsProblemKind = 'login' | 'consent' | 'denied' | 'invalid' | 'timeout' | 'error';

/** Classifies a failed request so the screen offers the right next step. */
export function metricsProblem(error: unknown): { kind: MetricsProblemKind; message: string } {
  if (error instanceof ApiError) {
    // 401 = no session or an expired one; CSRF_INVALID = the security token expired with it.
    if (error.status === 401 || error.code === 'CSRF_INVALID')
      return { kind: 'login', message: 'Bạn cần đăng nhập để ghi và xem chỉ số.' };
    if (error.code === 'HEALTH_CONSENT_REQUIRED')
      return { kind: 'consent', message: error.message };
    if (error.code === 'ACCESS_DENIED') return { kind: 'denied', message: error.message };
    if (error.code === 'HEALTH_METRICS_INVALID') return { kind: 'invalid', message: error.message };
    return { kind: 'error', message: error.message };
  }
  if (isTimeout(error))
    return { kind: 'timeout', message: 'Máy chủ phản hồi quá chậm. Vui lòng thử lại.' };
  return { kind: 'error', message: 'Không kết nối được máy chủ. Vui lòng thử lại.' };
}

/** Shown when a save timed out and a follow-up read could not confirm it either way. */
export const METRIC_SAVE_UNSURE_MESSAGE =
  'Máy chủ phản hồi quá chậm nên chưa biết chỉ số đã được lưu hay chưa. Các giá trị bạn nhập vẫn được giữ; bấm “Lưu chỉ số” để gửi lại (gửi lại không bị trùng).';

/** Text of the notice after a failed save. When the session is gone the typed values stay on screen. */
export function metricSaveFailedText(problem: { kind: MetricsProblemKind; message: string }) {
  const keep =
    problem.kind === 'login' || problem.kind === 'consent'
      ? ' Các giá trị bạn nhập vẫn được giữ trên màn hình.'
      : '';
  return `Chưa lưu được. ${problem.message}${keep}`;
}

/** True when the server already holds, for that day, exactly the values that were sent: a save whose answer got lost. */
export function metricIsStored(view: HealthMetricsView, date: string, body: HealthMetricInput) {
  const point = view.points.find((item) => item.date === date);
  if (!point) return false;
  return (
    (body.weightKg === undefined || point.weightKg === body.weightKg) &&
    (body.sleepHours === undefined || point.sleepHours === body.sleepHours)
  );
}
