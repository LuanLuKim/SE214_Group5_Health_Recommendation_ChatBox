import { careLevelSchema, type ReviewDetail, type ReviewQueueItem } from '@health/contracts';
import { ApiError, getJson } from '../../../lib/api';

export type M1Detail = Extract<ReviewDetail, { subjectType: 'RULE' | 'CHUNK' }>;
export type Subject = M1Detail['subjectType'];
export const pageSize = 20;
const path = '/api/v1/knowledge/reviews';

function invalidResponse() {
  return new ApiError(502, 'INVALID_REVIEW', 'Dữ liệu kiểm duyệt không hợp lệ.', undefined);
}

function validItem(item: ReviewQueueItem, type: Subject) {
  return (
    item?.subjectType === type &&
    item.reviewStatus === 'PENDING_REVIEW' &&
    typeof item.id === 'string' &&
    !!item.id &&
    typeof item.title === 'string' &&
    typeof item.sourceName === 'string' &&
    typeof item.updatedAt === 'string'
  );
}

export async function loadQueue(type: Subject, offset: number, signal?: AbortSignal) {
  const query = new URLSearchParams({
    subjectType: type,
    limit: String(pageSize),
    offset: String(offset),
  });
  const { data, meta } = await getJson<ReviewQueueItem[]>(path + '?' + query, signal);
  const total = meta?.total;
  if (
    !Array.isArray(data) ||
    !data.every((item) => validItem(item, type)) ||
    typeof total !== 'number' ||
    !Number.isSafeInteger(total) ||
    total < data.length
  ) {
    throw invalidResponse();
  }
  return { items: data, total };
}

function strings(values: unknown) {
  return Array.isArray(values) && values.every((value) => typeof value === 'string');
}

// Review snapshots can contain invalid drafts. Keep them readable for the reviewer,
// but never render another subject or silently drop malformed conditions and flags.
function validContent(detail: M1Detail) {
  const { content } = detail;
  if (typeof content.sourceUrl !== 'string') return false;
  if (detail.subjectType === 'RULE') {
    const rule = detail.content;
    return (
      typeof rule.name === 'string' &&
      typeof rule.sourceName === 'string' &&
      rule.reviewStatus === 'PENDING_REVIEW' &&
      careLevelSchema.safeParse(rule.careLevel).success &&
      strings(rule.conditions?.all) &&
      strings(rule.conditions?.any) &&
      strings(rule.requiredFields) &&
      strings(rule.specialtyIds)
    );
  }
  const chunk = detail.content;
  return (
    typeof chunk.articleTitle === 'string' &&
    ['DRAFT', 'PENDING_REVIEW', 'APPROVED', 'RETURNED'].includes(chunk.articleReviewStatus) &&
    (chunk.heading === null || typeof chunk.heading === 'string') &&
    strings(chunk.headingPath) &&
    typeof chunk.text === 'string' &&
    (chunk.originalText === null || typeof chunk.originalText === 'string') &&
    typeof chunk.language === 'string' &&
    typeof chunk.fetchedAt === 'string' &&
    strings(chunk.scopeTags) &&
    strings(chunk.ruleTags) &&
    [null, 'pending', 'flagged', 'auto_verified', 'reviewer_corrected'].includes(
      chunk.translationStatus,
    )
  );
}

export async function loadDetail(type: Subject, id: string, signal?: AbortSignal) {
  const { data } = await getJson<M1Detail>(
    path + '/' + encodeURIComponent(id) + '?subjectType=' + type,
    signal,
  );
  if (
    data?.subjectType !== type ||
    !validItem(data.item, type) ||
    data.item.id !== id ||
    data.content?.id !== id ||
    !validContent(data)
  )
    throw invalidResponse();
  return data;
}
