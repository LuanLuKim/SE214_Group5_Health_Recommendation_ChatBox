import type { ArticleDraft, ReviewStatus, TemplateDraft } from '@health/contracts';
import { ApiError } from '../../lib/api';

export const authoringStatusLabels: Record<ReviewStatus, string> = {
  DRAFT: 'Nháp',
  PENDING_REVIEW: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  RETURNED: 'Trả lại',
  RETIRED: 'Ngừng sử dụng',
};
export type AuthoringFilter = 'ALL' | ReviewStatus;
export type AuthoringItem =
  { kind: 'article'; content: ArticleDraft } | { kind: 'template'; content: TemplateDraft };
export interface AuthoringData {
  articles: ArticleDraft[];
  templates: TemplateDraft[];
}
export interface AuthoringState {
  status: 'loading' | 'ready' | 'error' | 'unauthenticated' | 'forbidden';
  items: AuthoringItem[];
  filter: AuthoringFilter;
  revision: number;
  message: string;
  requestId: string | undefined;
}
export const initialAuthoringState: AuthoringState = {
  status: 'loading',
  items: [],
  filter: 'ALL',
  revision: 0,
  message: '',
  requestId: undefined,
};
export type AuthoringAction =
  | { type: 'filter'; filter: AuthoringFilter }
  | { type: 'retry' }
  | { type: 'loaded'; revision: number; data: AuthoringData }
  | { type: 'failed'; revision: number; error: unknown };

export function authoringReducer(state: AuthoringState, action: AuthoringAction): AuthoringState {
  if (action.type === 'filter') return { ...state, filter: action.filter };
  if (action.type === 'retry')
    return {
      ...initialAuthoringState,
      filter: state.filter,
      revision: state.revision + 1,
    };
  if (action.revision !== state.revision) return state;
  if (action.type === 'loaded') {
    const items: AuthoringItem[] = [
      ...action.data.articles.map((content) => ({ kind: 'article' as const, content })),
      ...action.data.templates.map((content) => ({ kind: 'template' as const, content })),
    ];
    // Both endpoints return newest-created first; preserve that order across content types.
    items.sort(
      (a, b) =>
        b.content.createdAt.localeCompare(a.content.createdAt) ||
        a.kind.localeCompare(b.kind) ||
        a.content.id.localeCompare(b.content.id),
    );
    return { ...state, status: 'ready', items, message: '', requestId: undefined };
  }
  const error = action.error;
  const status = error instanceof ApiError ? error.status : undefined;
  return {
    ...state,
    items: [],
    status: status === 401 ? 'unauthenticated' : status === 403 ? 'forbidden' : 'error',
    message:
      status === 401
        ? 'Vui lòng đăng nhập để quản lý nội dung.'
        : status === 403
          ? 'Tài khoản của bạn không có quyền quản lý nội dung.'
          : error instanceof ApiError
            ? error.message
            : 'Không thể tải nội dung. Vui lòng thử lại.',
    requestId: error instanceof ApiError ? error.requestId : undefined,
  };
}

export function visibleAuthoringItems(state: AuthoringState) {
  return state.items.filter(
    (item) => state.filter === 'ALL' || item.content.reviewStatus === state.filter,
  );
}

const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'Asia/Ho_Chi_Minh',
});
export function authoringDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Chưa có ngày cập nhật' : dateFormat.format(date);
}

const goals: Record<TemplateDraft['goal'], string> = {
  SLEEP: 'Ngủ tốt hơn',
  MAINTAIN: 'Giữ cân',
  GAIN: 'Tăng cân',
  LOSE: 'Giảm cân',
};
export function authoringDescription(item: AuthoringItem) {
  return item.kind === 'article'
    ? `Bài viết · ${item.content.topic}`
    : `Mẫu kế hoạch · ${goals[item.content.goal] ?? item.content.goal}`;
}
