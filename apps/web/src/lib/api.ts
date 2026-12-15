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
const accountsPath = '/api/v1/accounts';

export interface RegistrationConsent {
  termsAccepted: true;
  healthDataProcessingAccepted: true;
  nonDiagnosticAcknowledged: true;
  adultConfirmed: true;
  termsVersion: string;
}

export interface EmailRegistrationRequest {
  email: string;
  displayName: string;
  password: string;
  consent: RegistrationConsent;
}

export interface RegistrationInitiation {
  email: string;
  expiresAt: string;
}

export interface RegistrationResult {
  id: string;
  email: string;
  displayName: string;
  status: string;
  createdAt: string;
}

export interface TermsDocument {
  version: string;
  effectiveDate: string;
  title: string;
  sections: Array<{ heading: string; content: string }>;
  notice: string;
}

export interface AccountSession {
  id: string;
  email: string;
  displayName: string;
  roles: string[];
  currentTermsVersion: string | null;
  currentTermsAccepted: boolean;
}

export interface AccountProfile {
  id: string;
  email: string;
  displayName: string;
  phoneNumber: string | null;
  avatarUrl: string | null;
}

export interface AccountLoginResult {
  userId: string;
  email: string;
  displayName: string;
  refreshExpiresAt: string;
}

export interface OAuthClientConfiguration {
  googleClientId: string;
  facebookAppId: string;
}

export type OAuthProvider = 'GOOGLE' | 'FACEBOOK';

export interface OAuthSignInRequest {
  provider: OAuthProvider;
  token: string;
  consent?: RegistrationConsent;
}

export interface AdminUser {
  id: string;
  email: string;
  displayName: string;
  status: 'ACTIVE' | 'LOCKED' | string;
  roles: string[];
  createdAt: string;
}

export interface AdminRole {
  key: string;
  name: string;
  description: string;
  builtIn: boolean;
  permissions: string[];
  createdAt: string;
  updatedAt: string;
}

export interface AdminPermission {
  key: string;
  name: string;
  description: string;
  builtIn: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminAuditLog {
  id: string;
  actorUserId: string;
  action: string;
  targetType: string;
  targetId: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface ApiPage<T> {
  items: T[];
  page: number;
  size: number;
  total: number;
}

export interface AdminUsersQuery {
  q?: string;
  status?: string;
  role?: string;
  page?: number;
  size?: number;
}

export interface AdminAuditLogsQuery {
  action?: string;
  targetType?: string;
  targetId?: string;
  page?: number;
  size?: number;
}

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

function shouldRefreshSession(method: string, path: string): boolean {
  const pathname = path.split('?')[0] ?? path;
  // UC-17 reads are private even though public articles share the knowledge prefix.
  if (
    method === 'GET' &&
    /^\/api\/v1\/knowledge\/(?:reviews|feedback|agent-checks)(?:\/|$)/.test(pathname)
  )
    return true;
  const publicPaths = [
    '/api/v1/csrf',
    '/api/v1/modules',
    '/api/v1/accounts/terms/',
    '/api/v1/accounts/oauth/config',
    '/api/v1/accounts/register',
    '/api/v1/accounts/register/',
    '/api/v1/accounts/login',
    '/api/v1/accounts/oauth',
    '/api/v1/accounts/forgot-password',
    '/api/v1/accounts/reset-password',
    '/api/v1/knowledge/',
  ];
  return (
    !publicPaths.some((publicPath) =>
      publicPath.endsWith('/') ? pathname.startsWith(publicPath) : pathname === publicPath,
    ) && !(method === 'POST' && pathname === `${accountsPath}/refresh`)
  );
}

function notifySessionExpired() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('health-account-session-expired'));
  }
}

let refreshInFlight: Promise<void> | null = null;

function refreshSession(): Promise<void> {
  if (!refreshInFlight) {
    refreshInFlight = sendJsonInternal<void>(
      'POST',
      `${accountsPath}/refresh`,
      undefined,
      undefined,
      false,
    )
      .then(() => undefined)
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

async function requestWithSessionRefresh(
  method: string,
  path: string,
  request: () => Promise<Response>,
): Promise<Response> {
  let response = await request();
  if (response.status !== 401 || !shouldRefreshSession(method, path)) return response;

  try {
    await refreshSession();
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) notifySessionExpired();
    throw error;
  }

  response = await request();
  if (response.status === 401) notifySessionExpired();
  return response;
}

export async function getJson<T>(path: string, signal?: AbortSignal): Promise<ApiSuccess<T>> {
  const timeout = AbortSignal.timeout(8000);
  const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const response = await requestWithSessionRefresh('GET', path, () =>
    fetch(`${origin}${path}`, {
      signal: requestSignal,
      headers: { Accept: 'application/json' },
      credentials: 'include',
    }),
  );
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
async function csrfToken(signal?: AbortSignal): Promise<string> {
  const { data } = await getJson<{ token: string }>('/api/v1/csrf', signal);
  if (typeof data.token !== 'string' || data.token.trim().length === 0) {
    throw new Error('CSRF token was missing from API response.');
  }
  return data.token;
}
async function sendJsonInternal<T>(
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  body?: unknown,
  signal?: AbortSignal,
  allowSessionRefresh = true,
): Promise<ApiSuccess<T>> {
  const timeout = AbortSignal.timeout(8000);
  const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const request = async () => {
    const token = await csrfToken(requestSignal);
    const headers: Record<string, string> = { Accept: 'application/json', 'X-XSRF-TOKEN': token };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const init: RequestInit = { method, signal: requestSignal, headers, credentials: 'include' };
    if (body !== undefined) init.body = JSON.stringify(body);
    return fetch(`${origin}${path}`, init);
  };
  const response = allowSessionRefresh
    ? await requestWithSessionRefresh(method, path, request)
    : await request();
  const payload: unknown = await response.json().catch(() => {
    requestSignal.throwIfAborted();
    return undefined;
  });
  if (!response.ok) {
    const error = apiFailure(payload);
    throw new ApiError(
      response.status,
      error?.code,
      error?.message || 'Không thể gửi yêu cầu. Vui lòng thử lại.',
      error?.requestId ?? response.headers.get('X-Request-ID') ?? undefined,
    );
  }
  return (payload ?? { data: undefined }) as ApiSuccess<T>;
}

export const sendJson = <T>(
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  body?: unknown,
  signal?: AbortSignal,
) => sendJsonInternal<T>(method, path, body, signal);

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

export const startEmailRegistration = (body: EmailRegistrationRequest) =>
  sendJson<RegistrationInitiation>('POST', `${accountsPath}/register`, body);

export const verifyEmailRegistration = (body: { email: string; code: string }) =>
  sendJson<RegistrationResult>('POST', `${accountsPath}/register/verify`, body);

export const resendRegistrationCode = (body: { email: string }) =>
  sendJson<RegistrationInitiation>('POST', `${accountsPath}/register/resend`, body);

export const getCurrentTerms = (signal?: AbortSignal) =>
  getJson<TermsDocument>(`${accountsPath}/terms/current`, signal);

export const login = (body: { email: string; password: string }) =>
  sendJson<AccountLoginResult>('POST', `${accountsPath}/login`, body);

export const getOAuthClientConfiguration = (signal?: AbortSignal) =>
  getJson<OAuthClientConfiguration>(`${accountsPath}/oauth/config`, signal);

export const oauthSignIn = (body: OAuthSignInRequest) =>
  sendJson<AccountLoginResult>('POST', `${accountsPath}/oauth`, body);

export const requestPasswordRecovery = (body: { email: string }) =>
  sendJson<{ message: string }>('POST', `${accountsPath}/forgot-password`, body);

export const resetPassword = (body: { email: string; code: string; newPassword: string }) =>
  sendJson<void>('POST', `${accountsPath}/reset-password`, body);

export async function getAccountSession(signal?: AbortSignal) {
  return getJson<AccountSession>(`${accountsPath}/me/session`, signal);
}

export const getAccountProfile = (signal?: AbortSignal) =>
  getJson<AccountProfile>(`${accountsPath}/me`, signal);

export const updateAccountProfile = (body: {
  displayName: string;
  phoneNumber: string | null;
  avatarUrl: string | null;
}) => sendJson<AccountProfile>('PUT', `${accountsPath}/me`, body);

export const changeAccountPassword = (body: { currentPassword: string; newPassword: string }) =>
  sendJson<void>('POST', `${accountsPath}/me/change-password`, body);

export const requestAccountDeletion = () =>
  sendJson<void>('POST', `${accountsPath}/me/deletion-request`);

export const confirmAccountDeletion = (body: { code: string }) =>
  sendJson<void>('POST', `${accountsPath}/confirm-deletion`, body);

export const acceptCurrentTerms = (consent: RegistrationConsent) =>
  sendJson<void>('POST', `${accountsPath}/me/consent`, consent);

export const logout = () => sendJson<void>('POST', `${accountsPath}/logout`);

export const refreshAccountSession = (signal?: AbortSignal) =>
  sendJsonInternal<AccountLoginResult>('POST', `${accountsPath}/refresh`, undefined, signal, false);

export function getAdminUsers(query: AdminUsersQuery = {}, signal?: AbortSignal) {
  const search = new URLSearchParams();
  if (query.q?.trim()) search.set('q', query.q.trim());
  if (query.status) search.set('status', query.status);
  if (query.role) search.set('role', query.role);
  if (query.page !== undefined) search.set('page', String(query.page));
  if (query.size !== undefined) search.set('size', String(query.size));
  const suffix = search.size ? `?${search}` : '';
  return getJson<ApiPage<AdminUser>>(`${accountsPath}/users${suffix}`, signal);
}

export function getAdminAuditLogs(query: AdminAuditLogsQuery = {}, signal?: AbortSignal) {
  const search = new URLSearchParams();
  if (query.action?.trim()) search.set('action', query.action.trim());
  if (query.targetType?.trim()) search.set('targetType', query.targetType.trim());
  if (query.targetId?.trim()) search.set('targetId', query.targetId.trim());
  if (query.page !== undefined) search.set('page', String(query.page));
  if (query.size !== undefined) search.set('size', String(query.size));
  const suffix = search.size ? `?${search}` : '';
  return getJson<ApiPage<AdminAuditLog>>(`${accountsPath}/audit-logs${suffix}`, signal);
}

export const createAdminUser = (body: {
  email: string;
  displayName: string;
  password: string;
}) => sendJson<AdminUser>('POST', `${accountsPath}/users`, body);

export const setAdminUserStatus = (id: string, status: 'ACTIVE' | 'LOCKED') =>
  sendJson<AdminUser>(
    'PATCH',
    `${accountsPath}/users/${encodeURIComponent(id)}/status`,
    { status },
  );

export const setAdminUserRoles = (id: string, roles: string[]) =>
  sendJson<AdminUser>(
    'PUT',
    `${accountsPath}/users/${encodeURIComponent(id)}/roles`,
    { roles },
  );

export const getAdminRoles = (signal?: AbortSignal) =>
  getJson<AdminRole[]>(`${accountsPath}/roles`, signal);

export const createAdminRole = (body: {
  key: string;
  name: string;
  description: string;
  permissions: string[];
}) => sendJson<AdminRole>('POST', `${accountsPath}/roles`, body);

export const updateAdminRole = (
  key: string,
  body: { name: string; description: string },
) =>
  sendJson<AdminRole>(
    'PATCH',
    `${accountsPath}/roles/${encodeURIComponent(key)}`,
    body,
  );

export const deleteAdminRole = (key: string) =>
  sendJson<void>('DELETE', `${accountsPath}/roles/${encodeURIComponent(key)}`);

export const setAdminRolePermissions = (key: string, permissions: string[]) =>
  sendJson<AdminRole>(
    'PUT',
    `${accountsPath}/roles/${encodeURIComponent(key)}/permissions`,
    { permissions },
  );

export const getAdminPermissions = (signal?: AbortSignal) =>
  getJson<AdminPermission[]>(`${accountsPath}/permissions`, signal);

export const createAdminPermission = (body: {
  key: string;
  name: string;
  description: string;
}) => sendJson<AdminPermission>('POST', `${accountsPath}/permissions`, body);

export const updateAdminPermission = (
  key: string,
  body: { name: string; description: string },
) =>
  sendJson<AdminPermission>(
    'PATCH',
    `${accountsPath}/permissions/${encodeURIComponent(key)}`,
    body,
  );

export const deleteAdminPermission = (key: string) =>
  sendJson<void>('DELETE', `${accountsPath}/permissions/${encodeURIComponent(key)}`);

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
