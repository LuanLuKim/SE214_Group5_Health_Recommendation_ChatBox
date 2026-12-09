import {
  moduleListSchema,
  type ApiFailure,
  type ArticleDetail,
  type ArticleSummary,
  type ApiSuccess,
  type FacilitySearchParams,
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
/**
 * Asks the backend for the current CSRF token. The XSRF-TOKEN cookie is scoped to /api/v1, so page
 * scripts cannot read it; the token is fetched for every write because signing in rotates it.
 */
async function csrfToken(signal?: AbortSignal): Promise<string> {
  const { data } = await getJson<{ token: string }>('/api/v1/csrf', signal);
  return data.token;
}

/**
 * Writes JSON with the CSRF header that every POST/PUT/PATCH/DELETE needs. Throws {@link ApiError}
 * when the server does not confirm the write, so callers only report success after a 2xx.
 */
export async function sendJson<T>(
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<ApiSuccess<T>> {
  const timeout = AbortSignal.timeout(8000);
  const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const token = await csrfToken(requestSignal);
  const headers: Record<string, string> = { Accept: 'application/json', 'X-XSRF-TOKEN': token };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const init: RequestInit = { method, signal: requestSignal, headers, credentials: 'include' };
  if (body !== undefined) init.body = JSON.stringify(body);
  const response = await fetch(`${origin}${path}`, init);
  const payload: unknown = await response.json().catch(() => {
    requestSignal.throwIfAborted();
    return undefined;
  });
  if (!response.ok) {
    const error = apiFailure(payload);
    throw new ApiError(
      response.status,
      error?.code,
      error?.message || 'Không lưu được thay đổi. Vui lòng thử lại.',
      error?.requestId ?? response.headers.get('X-Request-ID') ?? undefined,
    );
  }
  return (payload ?? { data: undefined }) as ApiSuccess<T>;
}

/**
 * Sends an authenticated POST request with CSRF protection and returns the raw SSE byte stream.
 * Throws {@link ApiError} using the shared error envelope when the server rejects the request.
 */
export async function postEventStream(
  path: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<ReadableStream<Uint8Array>> {
  const timeout = AbortSignal.timeout(60_000);
  const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const token = await csrfToken(requestSignal);
  const headers: Record<string, string> = {
    Accept: 'text/event-stream',
    'X-XSRF-TOKEN': token,
  };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const init: RequestInit = {
    method: 'POST',
    signal: requestSignal,
    headers,
    credentials: 'include',
  };
  if (body !== undefined) init.body = JSON.stringify(body);
  const response = await fetch(`${origin}${path}`, init);
  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => {
      requestSignal.throwIfAborted();
      return undefined;
    });
    const error = apiFailure(payload);
    throw new ApiError(
      response.status,
      error?.code,
      error?.message || 'Dịch vụ AI đang tạm thời gián đoạn.',
      error?.requestId ?? response.headers.get('X-Request-ID') ?? undefined,
    );
  }
  if (!response.body) {
    throw new ApiError(
      502,
      'EMPTY_STREAM',
      'Không nhận được luồng phản hồi từ máy chủ.',
      response.headers.get('X-Request-ID') ?? undefined,
    );
  }
  return response.body;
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

export function getFacilities(query: string | FacilitySearchParams = {}, signal?: AbortSignal) {
  const params = typeof query === 'string' ? { q: query } : query;
  const search = new URLSearchParams({ q: params.q ?? '' });
  if (params.province) search.set('province', params.province);
  if (params.specialty) search.set('specialty', params.specialty);
  return getJson<FacilitySummary[]>(`/api/v1/knowledge/facilities?${search}`, signal);
}

export const getFacility = (id: string, signal?: AbortSignal) =>
  getJson<FacilitySummary>(`/api/v1/knowledge/facilities/${encodeURIComponent(id)}`, signal);
