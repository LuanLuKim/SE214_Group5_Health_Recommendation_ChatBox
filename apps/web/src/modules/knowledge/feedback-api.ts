import type {
  ReviewFeedback,
  ReviewFeedbackQuery,
  FeedbackResolutionInput,
  FeedbackResolutionResult,
} from '@health/contracts';
import { getJson, sendJson } from '../../lib/api';

export function getReviewFeedback(query: ReviewFeedbackQuery = {}, signal?: AbortSignal) {
  const params = new URLSearchParams({
    status: query.status ?? 'OPEN',
    limit: String(query.limit ?? 20),
    offset: String(query.offset ?? 0),
  });
  if (query.reason?.trim()) params.set('reason', query.reason.trim());
  if (query.from) params.set('from', query.from);
  if (query.to) params.set('to', query.to);
  return getJson<ReviewFeedback[]>(`/api/v1/knowledge/feedback?${params}`, signal);
}
export function resolveReviewFeedback(
  id: string,
  input: FeedbackResolutionInput,
  signal?: AbortSignal,
) {
  return sendJson<FeedbackResolutionResult>(
    'PATCH',
    `/api/v1/knowledge/feedback/${encodeURIComponent(id)}`,
    { status: 'RESOLVED', note: input.note },
    signal,
  );
}
