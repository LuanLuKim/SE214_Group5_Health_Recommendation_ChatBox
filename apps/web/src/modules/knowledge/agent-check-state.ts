import { agentCheckInputSchema, type AgentCheck, type AgentCheckQuery } from '@health/contracts';
import { ApiError } from '../../lib/api';
import { feedbackQuery } from './feedback-state';
export const verdictLabels = { PASS: 'Đạt', FAIL: 'Không đạt' };
export const categoryLabels = {
  CONTENT: 'Nội dung (M2)',
  RULE: 'Quy tắc (M1)',
  RESPONSE: 'Cách trả lời (M4)',
};
export interface AgentFilters {
  verdict: '' | NonNullable<AgentCheckQuery['verdict']>;
  errorCategory: '' | NonNullable<AgentCheckQuery['errorCategory']>;
  from: string;
  to: string;
}
export const defaultAgentFilters: AgentFilters = {
  verdict: '',
  errorCategory: '',
  from: '',
  to: '',
};
export function agentQuery(filters: AgentFilters): AgentCheckQuery {
  // Use the same inclusive/exclusive local-time conversion as the feedback filters.
  const { from, to } = feedbackQuery({
    reason: '',
    status: 'OPEN',
    from: filters.from,
    to: filters.to,
  });
  return {
    ...(filters.verdict ? { verdict: filters.verdict } : {}),
    ...(filters.errorCategory ? { errorCategory: filters.errorCategory } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
  };
}
export function parseAgentCheck(value: AgentCheck): AgentCheck {
  const { id, reviewerId, reviewedAt, ...input } = value;
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (
    !uuid.test(id) ||
    (reviewerId !== null && !uuid.test(reviewerId)) ||
    typeof reviewedAt !== 'string' ||
    Number.isNaN(Date.parse(reviewedAt))
  )
    throw new Error('Invalid agent check metadata');
  return { ...agentCheckInputSchema.parse(input), id, reviewerId, reviewedAt };
}
export function agentReadError(error: unknown) {
  if (error instanceof ApiError && error.status === 401)
    return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
  if (error instanceof ApiError && error.status === 403)
    return 'Bạn không có quyền kiểm định agent.';
  if (error instanceof ApiError && error.status === 404) return 'Không tìm thấy bản ghi kiểm định.';
  return 'Không thể tải kết quả kiểm định. Vui lòng thử lại.';
}
