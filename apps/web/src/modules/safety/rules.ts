import {
  ruleDraftInputSchema,
  type CareLevel,
  type ReviewStatus,
  type RuleDraftInput,
  type SafetyRule,
} from '@health/contracts';
import { ApiError } from '../../lib/api';

/** Pure UC-16 screen logic, kept out of components so it can be tested without a browser. */

export interface RuleActions {
  canEdit: boolean;
  canSubmit: boolean;
  /** Why the rule cannot be submitted, when it is editable but not ready. */
  submitBlockedReason: string | null;
}

/** Drafts need a required condition and source, and synthetic fixtures stay out of the queue. */
export function ruleActions(
  rule: Pick<
    SafetyRule,
    'reviewStatus' | 'sourceName' | 'sourceUrl' | 'conditions' | 'isSynthetic'
  >,
): RuleActions {
  const editable = rule.reviewStatus === 'DRAFT' || rule.reviewStatus === 'RETURNED';
  if (!editable) return { canEdit: false, canSubmit: false, submitBlockedReason: null };
  let submitBlockedReason = null;
  if (rule.isSynthetic) {
    submitBlockedReason = 'Quy tắc giả lập không vào hàng đợi duyệt.';
  } else if (!rule.conditions?.all?.some((term) => term.trim())) {
    submitBlockedReason = 'Cần ít nhất một điều kiện bắt buộc trước khi gửi duyệt.';
  } else if (!rule.sourceName?.trim() || !isHttpUrlWithoutCredentials(rule.sourceUrl)) {
    submitBlockedReason = 'Cần có tên nguồn và đường dẫn nguồn hợp lệ trước khi gửi duyệt.';
  }
  return { canEdit: true, canSubmit: submitBlockedReason === null, submitBlockedReason };
}

export function isHttpUrlWithoutCredentials(value: string): boolean {
  if (!value || value.length > 2000) return false;
  try {
    const url = new URL(value);
    return /^https?:\/\/[^\s\\]+$/i.test(value) && !url.username && !url.password;
  } catch {
    return false;
  }
}

export type StatusFilter = ReviewStatus | 'ALL';

export function filterRules(rules: SafetyRule[], filter: StatusFilter): SafetyRule[] {
  return filter === 'ALL' ? rules : rules.filter((rule) => rule.reviewStatus === filter);
}

/** Form state: list fields are edited as one term per line. */
export interface RuleForm {
  name: string;
  all: string;
  any: string;
  requiredFields: string;
  specialtyIds: string;
  careLevel: CareLevel | '';
  sourceName: string;
  sourceUrl: string;
}

export const emptyRuleForm: RuleForm = {
  name: '',
  all: '',
  any: '',
  requiredFields: '',
  specialtyIds: '',
  careLevel: '',
  sourceName: '',
  sourceUrl: '',
};

export function formFromRule(rule: RuleDraftInput): RuleForm {
  return {
    name: rule.name,
    all: rule.conditions?.all?.join('\n') ?? '',
    any: rule.conditions?.any?.join('\n') ?? '',
    requiredFields: rule.requiredFields.join('\n'),
    specialtyIds: rule.specialtyIds.join('\n'),
    careLevel: rule.careLevel,
    sourceName: rule.sourceName ?? '',
    sourceUrl: rule.sourceUrl ?? '',
  };
}

function lines(value: string): string[] {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '');
}

export type FieldErrors = Partial<Record<keyof RuleForm, string>>;

const fieldMessages: Record<keyof RuleForm, string> = {
  name: 'Nhập tên quy tắc (tối đa 200 ký tự).',
  all: 'Cần ít nhất 1 và tối đa 20 điều kiện bắt buộc, mỗi điều kiện tối đa 120 ký tự.',
  any: 'Tối đa 20 điều kiện, mỗi điều kiện tối đa 120 ký tự.',
  requiredFields: 'Tối đa 20 trường, mỗi trường tối đa 120 ký tự.',
  specialtyIds: 'Tối đa 20 chuyên khoa, mỗi mục tối đa 120 ký tự.',
  careLevel: 'Chọn một trong 5 mức cảnh báo.',
  sourceName: 'Nhập tên nguồn (tối đa 200 ký tự).',
  sourceUrl: 'Nhập đường dẫn http(s) hợp lệ, không chứa tên đăng nhập hay mật khẩu.',
};

/** Validates with the shared contract schema, so the form and the API agree on every rule. */
export function validateRuleForm(
  form: RuleForm,
): { ok: true; input: RuleDraftInput } | { ok: false; errors: FieldErrors } {
  const candidate = {
    name: form.name,
    conditions: { all: lines(form.all), any: lines(form.any) },
    requiredFields: lines(form.requiredFields),
    careLevel: form.careLevel,
    specialtyIds: lines(form.specialtyIds),
    sourceName: form.sourceName,
    sourceUrl: form.sourceUrl.trim(),
  };
  const parsed = ruleDraftInputSchema.safeParse(candidate);
  if (parsed.success) {
    return isHttpUrlWithoutCredentials(parsed.data.sourceUrl)
      ? { ok: true, input: parsed.data }
      : { ok: false, errors: { sourceUrl: fieldMessages.sourceUrl } };
  }
  const errors: FieldErrors = {};
  for (const issue of parsed.error.issues) {
    const [first, second] = issue.path;
    const field = (first === 'conditions' ? second : first) as keyof RuleForm | undefined;
    if (field && field in fieldMessages) errors[field] = fieldMessages[field];
  }
  if (Object.keys(errors).length === 0) errors.name = 'Bản nháp quy tắc không hợp lệ.';
  return { ok: false, errors };
}

/** What the screen should do with an API error code. */
export interface ErrorView {
  message: string;
  /** The rule changed state on the server; reload it before anything else. */
  reload: boolean;
}

export function errorView(error: unknown): ErrorView {
  if (error instanceof DOMException && error.name === 'TimeoutError') {
    return { message: 'Máy chủ phản hồi quá lâu. Vui lòng thử lại.', reload: false };
  }
  if (!(error instanceof ApiError)) {
    return { message: 'Không thể kết nối API. Vui lòng thử lại.', reload: false };
  }
  switch (error.code) {
    case 'SESSION_INVALID':
      return {
        message: 'Đăng nhập bằng tài khoản có quyền quản lý quy tắc rồi thử lại.',
        reload: false,
      };
    case 'AUTH_NOT_CONFIGURED':
      return {
        message:
          'Máy chủ chưa bật đăng nhập. Hãy dùng môi trường có tài khoản chuyên gia nội dung.',
        reload: false,
      };
    case 'ACCESS_DENIED':
      return {
        message: 'Tài khoản hiện tại không có quyền quản lý quy tắc cảnh báo.',
        reload: false,
      };
    case 'UNKNOWN_SAFETY_FACT':
      return {
        message: 'Kiểm tra mã trong các ô điều kiện và thông tin cần hỏi thêm theo từ điển fact.',
        reload: false,
      };
    case 'RULE_NOT_EDITABLE':
    case 'RULE_CHANGED':
    case 'RULE_NOT_FOUND':
      return { message: error.message, reload: true };
    default:
      return { message: error.message, reload: false };
  }
}

const ruleDate = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});
const ruleTime = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function formatRuleDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : `${ruleDate.format(date)} ${ruleTime.format(date)}`;
}
