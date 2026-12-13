import type {
  ReviewQueueItem,
  ReviewQueueQuery,
  ReviewDetail,
  ReviewDecisionInput,
  ReviewDecisionResult,
} from '@health/contracts';
import { getJson, sendJson } from '../../lib/api';

export function getReviewQueue(query: ReviewQueueQuery = {}, signal?: AbortSignal) {
  const params = new URLSearchParams();
  if (query.subjectType) params.set('subjectType', query.subjectType);
  params.set('limit', String(query.limit ?? 20));
  params.set('offset', String(query.offset ?? 0));
  return getJson<ReviewQueueItem[]>(`/api/v1/knowledge/reviews?${params}`, signal);
}

export type EditorialReviewType = 'ARTICLE' | 'TEMPLATE';
export const getEditorialReview = (
  id: string,
  subjectType: EditorialReviewType,
  signal?: AbortSignal,
) =>
  getJson<ReviewDetail>(
    `/api/v1/knowledge/reviews/${encodeURIComponent(id)}?${new URLSearchParams({ subjectType })}`,
    signal,
  );

export function decideEditorialReview(
  id: string,
  input: ReviewDecisionInput & { subjectType: EditorialReviewType },
  signal?: AbortSignal,
) {
  // Never forward actor fields or content supplied by the caller.
  const { subjectType, decision, version, note } = input;
  return sendJson<ReviewDecisionResult>(
    'POST',
    `/api/v1/knowledge/reviews/${encodeURIComponent(id)}/decision`,
    { subjectType, decision, version, note },
    signal,
  );
}
