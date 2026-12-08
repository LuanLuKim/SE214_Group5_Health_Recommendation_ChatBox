import { ApiError } from '../../lib/api';
import type { Channel, Goal } from './lifestyle-api';

/** Display helpers for M6 screens: Vietnamese labels, dd/mm/yyyy dates and 24h times (NFR-22). */

export const GOALS: { value: Goal; label: string }[] = [
  { value: 'SLEEP', label: 'Cải thiện giấc ngủ' },
  { value: 'MAINTAIN', label: 'Duy trì vóc dáng' },
  { value: 'GAIN', label: 'Tăng cân' },
  { value: 'LOSE', label: 'Giảm cân' },
];

export const goalLabel = (goal: Goal) => GOALS.find((item) => item.value === goal)?.label ?? goal;

/** ISO weekday numbers as the API uses them: 1 = Monday … 7 = Sunday. */
export const WEEKDAYS: { value: number; short: string }[] = [
  { value: 1, short: 'T2' },
  { value: 2, short: 'T3' },
  { value: 3, short: 'T4' },
  { value: 4, short: 'T5' },
  { value: 5, short: 'T6' },
  { value: 6, short: 'T7' },
  { value: 7, short: 'CN' },
];

export function daysLabel(days: number[]): string {
  const sorted = [...new Set(days)].sort((a, b) => a - b);
  if (sorted.length === 7) return 'Mỗi ngày';
  return sorted.map((day) => WEEKDAYS.find((item) => item.value === day)?.short ?? '').join(', ');
}

/** `yyyy-mm-dd` → `dd/mm/yyyy`; anything else is returned unchanged. */
export function formatDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : value;
}

/** ISO instant → `dd/mm/yyyy HH:mm` in the given IANA time zone. */
export function formatDateTime(value: string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(value));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? '';
  return `${part('day')}/${part('month')}/${part('year')} ${part('hour')}:${part('minute')}`;
}

/** A 0–1 ratio, as in plan history (`completionRate` of a past plan). */
export const percent = (rate: number | null) =>
  rate === null ? '—' : `${Math.round(rate * 100)}%`;

/** A value already in percent, as in today's progress (`DailyProgress.completionRate`, 0–100). */
export const percentPoints = (value: number) => `${Math.round(value)}%`;

export type LoadProblem = 'login' | 'consent' | 'error';

/** Classifies a failed request so the screen shows the right next step instead of a raw error. */
export function loadProblem(error: unknown): { kind: LoadProblem; message: string } {
  if (error instanceof ApiError && error.status === 401)
    return { kind: 'login', message: 'Bạn cần đăng nhập để dùng chức năng này.' };
  if (error instanceof ApiError && error.code === 'HEALTH_CONSENT_REQUIRED')
    return { kind: 'consent', message: error.message };
  if (error instanceof ApiError) return { kind: 'error', message: error.message };
  return { kind: 'error', message: 'Không kết nối được máy chủ. Vui lòng thử lại.' };
}

export const errorMessage = (error: unknown) => loadProblem(error).message;

export type Draft = {
  content: string;
  activityId: string;
  localTime: string;
  daysOfWeek: number[];
  channel: Channel;
};
export const EMPTY_DRAFT: Draft = {
  content: '',
  activityId: '',
  localTime: '07:00',
  daysOfWeek: [1, 2, 3, 4, 5, 6, 7],
  channel: 'EMAIL',
};

/** Client-side check before saving (A1); the server checks everything again. */
export function draftErrors(
  draft: Draft,
): Partial<Record<'content' | 'localTime' | 'daysOfWeek', string>> {
  const errors: Partial<Record<'content' | 'localTime' | 'daysOfWeek', string>> = {};
  if (!draft.activityId && !draft.content.trim())
    errors.content = 'Nhập nội dung hoặc chọn một hoạt động.';
  if (draft.content.length > 200) errors.content = 'Nội dung tối đa 200 ký tự.';
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(draft.localTime))
    errors.localTime = 'Giờ nhắc phải theo dạng 24 giờ, ví dụ 07:30.';
  if (draft.daysOfWeek.length === 0) errors.daysOfWeek = 'Chọn ít nhất một ngày.';
  return errors;
}
