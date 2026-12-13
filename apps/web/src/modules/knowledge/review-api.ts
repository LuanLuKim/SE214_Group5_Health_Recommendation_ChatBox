import type { ReviewQueueItem, ReviewQueueQuery } from '@health/contracts';
import { getJson } from '../../lib/api';

export function getReviewQueue(query: ReviewQueueQuery = {}, signal?: AbortSignal) {
  const params = new URLSearchParams();
  if (query.subjectType) params.set('subjectType', query.subjectType);
  params.set('limit', String(query.limit ?? 20));
  params.set('offset', String(query.offset ?? 0));
  return getJson<ReviewQueueItem[]>(`/api/v1/knowledge/reviews?${params}`, signal);
}
