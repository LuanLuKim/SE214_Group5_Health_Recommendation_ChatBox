import type { ReviewContentType, ReviewQueueItem } from '@health/contracts';
import { ApiError } from '../../lib/api';

export const reviewLabels: Record<ReviewContentType, string> = {
  ARTICLE: 'Bài viết',
  TEMPLATE: 'Mẫu kế hoạch',
  RULE: 'Quy tắc cảnh báo',
  CHUNK: 'Tài liệu M7',
};
export function reviewError(error: unknown) {
  if (error instanceof ApiError && error.status === 401)
    return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
  if (error instanceof ApiError && error.status === 403)
    return 'Bạn không có quyền duyệt nội dung.';
  return 'Không thể tải hàng đợi duyệt. Vui lòng thử lại.';
}
export function reviewTime(value: string | null) {
  if (!value) return 'Chưa có thông tin';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Chưa có thông tin';
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
}
export type QueueState =
  | { status: 'loading' }
  | { status: 'error'; message: string; denied: boolean }
  | { status: 'ready'; items: ReviewQueueItem[]; total: number; totalPages: number };
