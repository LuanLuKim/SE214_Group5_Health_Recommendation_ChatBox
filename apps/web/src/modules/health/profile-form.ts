import type { HealthProfile, HealthProfileInput, HealthSex } from '@health/contracts';
import { ApiError } from '../../lib/api';

/**
 * UC-04 display and validation helpers: Vietnamese labels, dd/mm/yyyy dates, decimal comma (NFR-22).
 * The client checks the same limits as the server (docs/API.md) only to answer faster (A3); the
 * server checks everything again and BMI is always the number the server returns.
 */

export const SEX_OPTIONS: { value: HealthSex; label: string }[] = [
  { value: 'FEMALE', label: 'Nữ' },
  { value: 'MALE', label: 'Nam' },
  { value: 'OTHER', label: 'Khác' },
  { value: 'UNSPECIFIED', label: 'Không muốn nêu' },
];

export const sexLabel = (sex: HealthSex | null) =>
  SEX_OPTIONS.find((item) => item.value === sex)?.label ?? '—';

export const LIMITS = {
  heightCm: { min: 50, max: 250 },
  weightKg: { min: 20, max: 300 },
  age: { min: 18, max: 120 },
  allergies: { maxItems: 20, maxLength: 50 },
} as const;

export const BMI_FALLBACK_NOTE =
  'BMI chỉ là chỉ số tham khảo, không thay thế tư vấn của nhân viên y tế.';

export type ProfileField = 'heightCm' | 'weightKg' | 'age' | 'sex' | 'foodAllergies';
/** Order of the fields on screen, so the first invalid one can take focus. */
export const FIELD_ORDER: ProfileField[] = ['heightCm', 'weightKg', 'age', 'sex', 'foodAllergies'];

export interface ProfileDraft {
  heightCm: string;
  weightKg: string;
  age: string;
  sex: HealthSex | '';
  /** One text box; entries are separated by commas, semicolons or new lines. */
  foodAllergies: string;
}

export const EMPTY_DRAFT: ProfileDraft = {
  heightCm: '',
  weightKg: '',
  age: '',
  sex: '',
  foodAllergies: '',
};

/** A profile exists once the user has saved at least one value; a new account returns all nulls (A2). */
export const hasProfile = (profile: HealthProfile) =>
  profile.heightCm !== null ||
  profile.weightKg !== null ||
  profile.age !== null ||
  profile.sex !== null ||
  profile.foodAllergies.length > 0;

const toText = (value: number | null) => (value === null ? '' : String(value).replace('.', ','));

export function draftFromProfile(profile: HealthProfile): ProfileDraft {
  return {
    heightCm: toText(profile.heightCm),
    weightKg: toText(profile.weightKg),
    age: toText(profile.age),
    sex: profile.sex ?? '',
    foodAllergies: profile.foodAllergies.join(', '),
  };
}

/** Accepts `65`, `65.5` and `65,5`; anything else (letters, exponents, empty) is not a number. */
export function parseNumber(text: string): number | null {
  const value = text.trim();
  if (!/^-?\d+([.,]\d+)?$/.test(value)) return null;
  return Number(value.replace(',', '.'));
}

/** Splits the allergy box into trimmed entries, dropping blanks and repeats (case-insensitive). */
export function splitAllergies(text: string): string[] {
  const seen = new Set<string>();
  const items: string[] = [];
  for (const part of text.split(/[,;\n]+/)) {
    const item = part.trim();
    const key = item.toLowerCase();
    if (item && !seen.has(key)) {
      seen.add(key);
      items.push(item);
    }
  }
  return items;
}

/** Client-side check before saving (A3). Messages name the field and the unit, never echo the value. */
export function profileErrors(draft: ProfileDraft): Partial<Record<ProfileField, string>> {
  const errors: Partial<Record<ProfileField, string>> = {};
  const { heightCm, weightKg, age, allergies } = LIMITS;

  const height = parseNumber(draft.heightCm);
  if (height === null) errors.heightCm = 'Chiều cao phải là một số, ví dụ 170.';
  else if (height < heightCm.min || height > heightCm.max)
    errors.heightCm = `Chiều cao phải từ ${heightCm.min} đến ${heightCm.max} cm.`;

  const weight = parseNumber(draft.weightKg);
  if (weight === null) errors.weightKg = 'Cân nặng phải là một số, ví dụ 65.';
  else if (weight < weightKg.min || weight > weightKg.max)
    errors.weightKg = `Cân nặng phải từ ${weightKg.min} đến ${weightKg.max} kg.`;

  const years = parseNumber(draft.age);
  if (years === null || !Number.isInteger(years)) errors.age = 'Tuổi phải là số nguyên, ví dụ 30.';
  else if (years < age.min || years > age.max)
    errors.age = `Tuổi phải từ ${age.min} đến ${age.max} (ứng dụng dành cho người từ ${age.min} tuổi).`;

  if (!draft.sex) errors.sex = 'Chọn giới tính.';

  const items = splitAllergies(draft.foodAllergies);
  if (items.length > allergies.maxItems)
    errors.foodAllergies = `Tối đa ${allergies.maxItems} mục dị ứng.`;
  else if (items.some((item) => item.length > allergies.maxLength))
    errors.foodAllergies = `Mỗi mục dị ứng tối đa ${allergies.maxLength} ký tự.`;

  return errors;
}

/** The PUT body, or null while the draft still has errors. */
export function toInput(draft: ProfileDraft): HealthProfileInput | null {
  if (Object.keys(profileErrors(draft)).length > 0 || draft.sex === '') return null;
  return {
    heightCm: parseNumber(draft.heightCm)!,
    weightKg: parseNumber(draft.weightKg)!,
    age: parseNumber(draft.age)!,
    sex: draft.sex,
    foodAllergies: splitAllergies(draft.foodAllergies),
  };
}

const numberFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });

/** `22.49` → `22,5`: one decimal, decimal comma. A missing BMI shows as a dash. */
export const formatBmi = (bmi: number | null) => (bmi === null ? '—' : numberFormat.format(bmi));

/** `65` + `kg` → `65 kg`; a missing value shows as a dash. */
export const formatMeasure = (value: number | null, unit: string) =>
  value === null ? '—' : `${numberFormat.format(value)} ${unit}`;

/** `yyyy-mm-dd` → `dd/mm/yyyy`; anything else is returned unchanged. */
export function formatDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : value;
}

export type ProfileProblemKind = 'login' | 'consent' | 'denied' | 'invalid' | 'timeout' | 'error';

/**
 * Where each recovery step lives. Both stay null until #228 ships the screens: `#accounts` is still a
 * placeholder (modules/accounts/Page.tsx), so linking there would send people to a dead end. When
 * #228 lands, set the two routes here (they may differ); nothing else in this module has to change.
 */
export const ACCOUNT_ROUTES: { login: string | null; consent: string | null } = {
  login: null,
  consent: null,
};

export interface Recovery {
  /** What the user can do now, written for what exists today. */
  guidance: string;
  /** Screen to open, or null while that screen does not exist yet. */
  href: string | null;
  linkLabel: string;
}

/** The next step for a 401 (sign in again) or a missing-consent 403 (confirm consent): two different roads. */
export function recoveryFor(
  kind: 'login' | 'consent',
  routes: { login: string | null; consent: string | null } = ACCOUNT_ROUTES,
): Recovery {
  if (kind === 'login')
    return {
      href: routes.login,
      linkLabel: 'Đăng nhập lại',
      guidance: routes.login
        ? 'Đăng nhập lại rồi quay về đây và bấm “Thử lại”.'
        : 'Màn hình đăng nhập chưa có trong bản này. Khi phiên đăng nhập đã được khôi phục, bấm “Thử lại”.',
    };
  return {
    href: routes.consent,
    linkLabel: 'Xác nhận đồng ý',
    guidance: routes.consent
      ? 'Xác nhận đồng ý xử lý dữ liệu sức khỏe rồi quay về đây và bấm “Thử lại”.'
      : 'Màn hình xác nhận đồng ý chưa có trong bản này. Khi bạn đã đồng ý, bấm “Thử lại”.',
  };
}

/** The browser gave up waiting (`AbortSignal.timeout` in lib/api.ts): the server may still have answered. */
export const isTimeout = (error: unknown) =>
  error instanceof DOMException && (error.name === 'TimeoutError' || error.name === 'AbortError');

/** Classifies a failed request so the screen offers the right next step instead of a raw error. */
export function profileProblem(error: unknown): { kind: ProfileProblemKind; message: string } {
  if (error instanceof ApiError) {
    // 401 = no session or an expired one; CSRF_INVALID = the security token expired with it.
    if (error.status === 401 || error.code === 'CSRF_INVALID')
      return {
        kind: 'login',
        message: 'Phiên đăng nhập đã hết hạn hoặc bạn chưa đăng nhập.',
      };
    if (error.code === 'HEALTH_CONSENT_REQUIRED')
      return { kind: 'consent', message: error.message };
    if (error.code === 'ACCESS_DENIED') return { kind: 'denied', message: error.message };
    if (error.code === 'HEALTH_PROFILE_INVALID') return { kind: 'invalid', message: error.message };
    return { kind: 'error', message: error.message };
  }
  if (isTimeout(error))
    return { kind: 'timeout', message: 'Máy chủ phản hồi quá chậm. Vui lòng thử lại.' };
  return { kind: 'error', message: 'Không kết nối được máy chủ. Vui lòng thử lại.' };
}

/** Shown when a save timed out and a follow-up read could not confirm it either way. */
export const SAVE_UNSURE_MESSAGE =
  'Máy chủ phản hồi quá chậm nên chưa biết hồ sơ đã được lưu hay chưa. Các giá trị bạn nhập vẫn được giữ; bấm “Lưu hồ sơ” để gửi lại (gửi lại không bị trùng).';

/** Text of the notice after a failed save. When the session is gone the typed values stay on screen. */
export function saveFailedText(problem: { kind: ProfileProblemKind; message: string }): string {
  const keep =
    problem.kind === 'login' || problem.kind === 'consent'
      ? ' Các giá trị bạn nhập vẫn được giữ trên màn hình.'
      : '';
  return `Chưa lưu được. ${problem.message}${keep}`;
}

const sameList = (a: string[], b: string[]) => {
  const key = (items: string[]) =>
    items
      .map((item) => item.toLowerCase())
      .sort()
      .join('\u0000');
  return a.length === b.length && key(a) === key(b);
};

/** True when the server's profile already holds exactly what was sent: a save whose answer got lost. */
export const sameProfile = (profile: HealthProfile, input: HealthProfileInput) =>
  profile.heightCm === input.heightCm &&
  profile.weightKg === input.weightKg &&
  profile.age === input.age &&
  profile.sex === input.sex &&
  sameList(profile.foodAllergies, input.foodAllergies ?? []);

/** True when the form holds something that is not saved yet. */
export const isDirty = (draft: ProfileDraft, profile: HealthProfile) =>
  JSON.stringify(draft) !== JSON.stringify(draftFromProfile(profile));
