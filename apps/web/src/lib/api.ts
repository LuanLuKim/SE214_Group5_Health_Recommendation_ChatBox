import {
  moduleListSchema,
  type ApiFailure,
  type ArticleDetail,
  type ArticleSummary,
  type ApiSuccess,
  type FacilitySummary,
} from '@health/contracts';

const origin = (import.meta.env?.VITE_API_ORIGIN ?? '').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | undefined,
    message: string,
    readonly requestId: string | undefined,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

function apiFailure(payload: unknown): ApiFailure['error'] | undefined {
  const error = (payload as Partial<ApiFailure> | null)?.error;
  if (
    typeof error?.code === 'string' &&
    typeof error.message === 'string' &&
    typeof error.requestId === 'string'
  ) {
    return error;
  }
  return undefined;
}

export async function getJson<T>(path: string, signal?: AbortSignal): Promise<ApiSuccess<T>> {
  const timeout = AbortSignal.timeout(8000);
  const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const response = await fetch(`${origin}${path}`, {
    signal: requestSignal,
    headers: { Accept: 'application/json' },
    credentials: 'include',
  });
  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => {
      requestSignal.throwIfAborted();
      return undefined;
    });
    const error = apiFailure(payload);
    throw new ApiError(
      response.status,
      error?.code,
      error?.message || 'Không thể tải dữ liệu. Vui lòng thử lại.',
      error?.requestId ?? response.headers.get('X-Request-ID') ?? undefined,
    );
  }
  return (await response.json()) as ApiSuccess<T>;
}
export async function getModules(signal?: AbortSignal) {
  const payload = await getJson<unknown>('/api/v1/modules', signal);
  return moduleListSchema.parse(payload.data);
}
export interface ArticleSearchParams {
  q?: string;
  topic?: string;
  limit?: number;
  offset?: number;
}

export function getArticles(query: string | ArticleSearchParams = {}, signal?: AbortSignal) {
  const params = typeof query === 'string' ? { q: query } : query;
  const search = new URLSearchParams({ q: params.q ?? '' });
  if (params.topic) search.set('topic', params.topic);
  if (params.limit !== undefined) search.set('limit', String(params.limit));
  if (params.offset !== undefined) search.set('offset', String(params.offset));
  return getJson<ArticleSummary[]>(`/api/v1/knowledge/articles?${search}`, signal);
}

export const getArticle = (id: string, signal?: AbortSignal) =>
  getJson<ArticleDetail>(`/api/v1/knowledge/articles/${encodeURIComponent(id)}`, signal);

export const getFacilities = (query: string, signal?: AbortSignal) =>
  getJson<FacilitySummary[]>(`/api/v1/knowledge/facilities?q=${encodeURIComponent(query)}`, signal);
