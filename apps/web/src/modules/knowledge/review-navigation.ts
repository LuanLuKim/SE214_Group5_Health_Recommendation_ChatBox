import type { EditorialReviewType } from './review-api';
import { reviewContentTypeSchema } from '@health/contracts';
export const reviewQueueHref = '#expert/review';
export function editorialReviewHref(id: string, subjectType: EditorialReviewType) {
  return `${reviewQueueHref}?${new URLSearchParams({ id, subjectType })}`;
}
export function editorialReviewRoute(
  hash: string,
): { id: string; subjectType: EditorialReviewType } | null {
  const params = new URLSearchParams(hash.split('?')[1] ?? '');
  const id = params.get('id');
  const subjectType = params.get('subjectType');
  const parsed = reviewContentTypeSchema.safeParse(subjectType);
  return id && parsed.success ? { id, subjectType: parsed.data } : null;
}
