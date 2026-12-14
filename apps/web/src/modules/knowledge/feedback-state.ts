import type { ReviewFeedbackQuery, ReviewFeedbackStatus } from '@health/contracts';
import { ApiError } from '../../lib/api';

export interface FeedbackFilters {
  reason: string;
  from: string;
  to: string;
  status: ReviewFeedbackStatus;
}
export const defaultFeedbackFilters: FeedbackFilters = {
  reason: '',
  from: '',
  to: '',
  status: 'OPEN',
};
export function feedbackQuery(filters: FeedbackFilters): ReviewFeedbackQuery {
  const reason = filters.reason.trim();
  if (reason.length > 200 || /[\u0000-\u001f\u007f-\u009f]/u.test(reason))
    throw new Error('Lý do tối đa 200 ký tự, không chứa ký tự điều khiển.');
  function timestamp(value: string) {
    if (!value) return undefined;
    if (
      !/^(?!0000)\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) ||
      Number.isNaN(new Date(value).getTime())
    )
      throw new Error('Thời điểm không hợp lệ.');
    const date = new Date(value);
    const parts = value.match(/\d+/g)!.map(Number);
    if (
      date.getFullYear() !== parts[0] ||
      date.getMonth() + 1 !== parts[1] ||
      date.getDate() !== parts[2]
    )
      throw new Error('Ngày không hợp lệ.');
    const iso = date.toISOString();
    if (!/^(?!0000)\d{4}-/.test(iso))
      throw new Error('Thời điểm nằm ngoài khoảng năm được hỗ trợ.');
    return iso;
  }
  const from = timestamp(filters.from),
    to = timestamp(filters.to);
  if (from && to && Date.parse(from) >= Date.parse(to))
    throw new Error('Thời điểm bắt đầu phải trước thời điểm kết thúc.');
  return {
    status: filters.status,
    ...(reason ? { reason } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
  };
}
export function feedbackReadError(error: unknown) {
  if (error instanceof ApiError && error.status === 401)
    return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
  if (error instanceof ApiError && error.status === 403)
    return 'Bạn không có quyền xem hoặc xử lý phản hồi AI.';
  return 'Không thể tải phản hồi AI. Vui lòng thử lại.';
}
