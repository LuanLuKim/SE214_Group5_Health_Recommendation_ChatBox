import test from 'node:test';
import assert from 'node:assert/strict';
import { type ArticleDetail, type ApiSuccess } from '@health/contracts';
import {
  ApiError,
  acceptCurrentTerms,
  getAccountSession,
  getOAuthClientConfiguration,
  getCurrentTerms,
  getArticle,
  getArticles,
  login,
  logout,
  oauthSignIn,
  requestPasswordRecovery,
  resendRegistrationCode,
  resetPassword,
  startEmailRegistration,
  verifyEmailRegistration,
} from '../../../apps/web/src/lib/api';

type FetchInput = Parameters<typeof fetch>[0];

const article: ArticleDetail = {
  id: '00000000-0000-4000-8000-000000000010',
  title: '[TEST] Bài viết kiểm thử API client',
  isSynthetic: true,
  topic: 'Chủ đề kiểm thử',
  content: '[TEST] Nội dung giả lập để kiểm thử API client.',
  source: {
    id: '00000000-0000-4000-8000-000000000010',
    name: '[TEST] Nguồn giả lập',
    url: 'https://example.invalid/articles/test',
    verifiedAt: '2026-11-01T00:00:00Z',
  },
  updatedAt: '2026-11-02T00:00:00Z',
};

test('current terms are loaded from the public accounts API', async (t) => {
  const terms = {
    version: 'v2',
    effectiveDate: '2026-12-01',
    title: 'Điều khoản mới',
    sections: [{ heading: 'Dịch vụ', content: 'Nội dung điều khoản.' }],
    notice: 'Bản cập nhật.',
  };
  t.mock.method(globalThis, 'fetch', async (input: FetchInput, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    assert.equal(url.pathname, '/api/v1/accounts/terms/current');
    assert.equal(init?.method, undefined);
    assert.equal(init?.credentials, 'include');
    assert.equal(new Headers(init?.headers).get('Accept'), 'application/json');
    return Response.json({ data: terms });
  });

  assert.deepEqual(await getCurrentTerms(), { data: terms });
});

test('keyword search remains compatible and preserves request settings', async (t) => {
  const query = 'kiểm thử & % + ? #';
  t.mock.method(globalThis, 'fetch', async (input: FetchInput, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    assert.equal(url.pathname, '/api/v1/knowledge/articles');
    assert.equal(url.searchParams.get('q'), query);
    assert.deepEqual([...url.searchParams.keys()], ['q']);
    assert.equal(init?.credentials, 'include');
    assert.equal(new Headers(init?.headers).get('Accept'), 'application/json');
    assert.ok(init?.signal instanceof AbortSignal);
    return Response.json({ data: [], meta: { status: 'SYNTHETIC_DATA' } });
  });

  await getArticles(query);
});

test('article search sends filters and pagination and retains the complete response', async (t) => {
  const { content: _content, ...summary } = article;
  const payload: ApiSuccess<(typeof summary)[]> = {
    data: [summary],
    meta: { status: 'DATABASE_RESULTS', total: 41, limit: 20, offset: 20, totalPages: 3 },
  };
  t.mock.method(globalThis, 'fetch', async (input: FetchInput) => {
    const url = new URL(String(input), 'http://localhost');
    assert.equal(url.pathname, '/api/v1/knowledge/articles');
    assert.equal(url.searchParams.get('q'), '[TEST] & +');
    assert.equal(url.searchParams.get('topic'), article.topic);
    assert.equal(url.searchParams.get('limit'), '20');
    assert.equal(url.searchParams.get('offset'), '20');
    return Response.json(payload);
  });

  const result = await getArticles({
    q: '[TEST] & +',
    topic: article.topic,
    limit: 20,
    offset: 20,
  });

  assert.deepEqual(result, payload);
});

test('clearing the topic omits that filter and preserves an explicit zero offset', async (t) => {
  const payload = {
    data: [],
    meta: { status: 'DATABASE_RESULTS', total: 0, limit: 20, offset: 0, totalPages: 0 },
  };
  t.mock.method(globalThis, 'fetch', async (input: FetchInput) => {
    const url = new URL(String(input), 'http://localhost');
    assert.equal(url.searchParams.get('q'), '');
    assert.equal(url.searchParams.has('topic'), false);
    assert.equal(url.searchParams.has('limit'), false);
    assert.equal(url.searchParams.get('offset'), '0');
    return Response.json(payload);
  });

  assert.deepEqual(await getArticles({ topic: '', offset: 0 }), payload);
});

test('omitting search options uses the backend defaults', async (t) => {
  t.mock.method(globalThis, 'fetch', async (input: FetchInput) => {
    const url = new URL(String(input), 'http://localhost');
    assert.deepEqual([...url.searchParams], [['q', '']]);
    return Response.json({ data: [] });
  });

  assert.deepEqual(await getArticles(), { data: [] });
});

test('article details retain content, source, dates and data status', async (t) => {
  const payload: ApiSuccess<ArticleDetail> = {
    data: article,
    meta: { status: 'SYNTHETIC_DATA' },
  };
  t.mock.method(globalThis, 'fetch', async (input: FetchInput) => {
    const url = new URL(String(input), 'http://localhost');
    assert.equal(url.pathname, `/api/v1/knowledge/articles/${article.id}`);
    assert.equal(url.search, '');
    return Response.json(payload);
  });

  assert.deepEqual(await getArticle(article.id), payload);
});

for (const [status, code, message] of [
  [400, 'INVALID_QUERY', 'Tham số q không hợp lệ.'],
  [404, 'NOT_FOUND', 'Không tìm thấy bài viết.'],
  [503, 'DATABASE_UNAVAILABLE', 'Kho dữ liệu tạm thời không khả dụng.'],
] as const) {
  test(`HTTP ${status} retains the API error code, message and request ID`, async (t) => {
    const requestId = 'test-request-id';
    t.mock.method(globalThis, 'fetch', async () =>
      Response.json({ error: { code, message, requestId } }, { status }),
    );

    await assert.rejects(getArticle(article.id), (error: unknown) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, status);
      assert.equal(error.code, code);
      assert.equal(error.message, message);
      assert.equal(error.requestId, requestId);
      return true;
    });
  });
}

test('non-JSON HTTP failures retain the status without exposing the raw response body', async (t) => {
  t.mock.method(
    globalThis,
    'fetch',
    async () =>
      new Response('<html>Proxy error</html>', {
        status: 502,
        headers: { 'Content-Type': 'text/html', 'X-Request-ID': 'test-proxy-request' },
      }),
  );

  await assert.rejects(getArticles(), (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.status, 502);
    assert.equal(error.code, undefined);
    assert.equal(error.message, 'Không thể tải dữ liệu. Vui lòng thử lại.');
    assert.equal(error.requestId, 'test-proxy-request');
    return true;
  });
});

test('HTTP failures with an unexpected JSON shape use the fallback error', async (t) => {
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ error: { message: 123 } }, { status: 500 }),
  );

  await assert.rejects(getArticles(), (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.status, 500);
    assert.equal(error.code, undefined);
    assert.equal(error.message, 'Không thể tải dữ liệu. Vui lòng thử lại.');
    assert.equal(error.requestId, undefined);
    return true;
  });
});

test('network failures remain distinct from HTTP API errors', async (t) => {
  const networkError = new TypeError('Failed to fetch');
  t.mock.method(globalThis, 'fetch', async () => {
    throw networkError;
  });

  await assert.rejects(getArticles(), (error: unknown) => error === networkError);
});

test('the caller can cancel an in-flight search', async (t) => {
  const controller = new AbortController();
  t.mock.method(globalThis, 'fetch', (_input: FetchInput, init?: RequestInit) => {
    const signal = init?.signal;
    assert.ok(signal);
    return new Promise<Response>((_resolve, reject) => {
      signal.throwIfAborted();
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    });
  });

  const request = getArticles({}, controller.signal);
  controller.abort();

  await assert.rejects(request, (error: unknown) => {
    assert.ok(error instanceof DOMException);
    assert.equal(error.name, 'AbortError');
    return true;
  });
});

test('requests retain the eight-second timeout and its distinct failure', async (t) => {
  const timeoutError = new DOMException('Request timed out', 'TimeoutError');
  t.mock.method(AbortSignal, 'timeout', (milliseconds: number) => {
    assert.equal(milliseconds, 8000);
    return AbortSignal.abort(timeoutError);
  });
  t.mock.method(globalThis, 'fetch', async (_input: FetchInput, init?: RequestInit) => {
    assert.ok(init?.signal);
    init.signal.throwIfAborted();
    return Response.json({ data: [] });
  });

  await assert.rejects(getArticle(article.id), (error: unknown) => error === timeoutError);
});

test('cancelling while reading an HTTP error body remains a cancellation', async (t) => {
  const controller = new AbortController();
  const response = new Response(null, { status: 404 });
  t.mock.method(response, 'json', async () => {
    controller.abort();
    throw controller.signal.reason;
  });
  t.mock.method(globalThis, 'fetch', async () => response);

  await assert.rejects(getArticle(article.id, controller.signal), (error: unknown) => {
    assert.ok(error instanceof DOMException);
    assert.equal(error.name, 'AbortError');
    return true;
  });
});

test('registration writes request CSRF tokens and use the backend registration endpoints', async (t) => {
  const calls: Array<{
    path: string;
    method: string;
    body: string | undefined;
    csrf: string | null;
  }> = [];
  t.mock.method(globalThis, 'fetch', async (input: FetchInput, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    const headers = new Headers(init?.headers);
    calls.push({
      path: url.pathname,
      method: init?.method ?? 'GET',
      body: typeof init?.body === 'string' ? init.body : undefined,
      csrf: headers.get('X-XSRF-TOKEN'),
    });
    if (url.pathname === '/api/v1/csrf') {
      return Response.json({ data: { token: `csrf-${calls.length}` } });
    }
    if (url.pathname.endsWith('/register')) {
      return Response.json(
        { data: { email: 'user@example.com', expiresAt: '2026-12-09T01:00:00Z' } },
        { status: 202 },
      );
    }
    if (url.pathname.endsWith('/register/verify')) {
      return Response.json(
        {
          data: {
            id: '00000000-0000-4000-8000-000000000010',
            email: 'user@example.com',
            displayName: 'Nguyễn Văn A',
            status: 'ACTIVE',
            createdAt: '2026-12-09T00:50:00Z',
          },
        },
        { status: 201 },
      );
    }
    return Response.json(
      { data: { email: 'user@example.com', expiresAt: '2026-12-09T01:10:00Z' } },
      { status: 202 },
    );
  });

  const consent = {
    termsAccepted: true,
    healthDataProcessingAccepted: true,
    nonDiagnosticAcknowledged: true,
    adultConfirmed: true,
    termsVersion: 'v1',
  } as const;
  const initial = await startEmailRegistration({
    email: 'user@example.com',
    displayName: 'Nguyễn Văn A',
    password: 'strong-pass-123',
    consent,
  });
  const verified = await verifyEmailRegistration({ email: 'user@example.com', code: '123456' });
  await resendRegistrationCode({ email: 'user@example.com' });

  assert.equal(initial.data.email, 'user@example.com');
  assert.equal(verified.data.status, 'ACTIVE');
  assert.deepEqual(
    calls.map(({ path, method }) => `${method} ${path}`),
    [
      'GET /api/v1/csrf',
      'POST /api/v1/accounts/register',
      'GET /api/v1/csrf',
      'POST /api/v1/accounts/register/verify',
      'GET /api/v1/csrf',
      'POST /api/v1/accounts/register/resend',
    ],
  );
  const writeCalls = calls.filter((call) => call.method === 'POST');
  assert.ok(writeCalls.every((call) => call.csrf?.startsWith('csrf-')));
  const registerCall = writeCalls[0];
  const verifyCall = writeCalls[1];
  assert.ok(registerCall);
  assert.ok(verifyCall);
  assert.deepEqual(JSON.parse(registerCall.body ?? '{}').consent, consent);
  assert.deepEqual(JSON.parse(verifyCall.body ?? '{}'), {
    email: 'user@example.com',
    code: '123456',
  });
});

test('registration stops when the CSRF endpoint returns an empty token', async (t) => {
  const paths: string[] = [];
  t.mock.method(globalThis, 'fetch', async (input: FetchInput) => {
    const url = new URL(String(input), 'http://localhost');
    paths.push(url.pathname);
    return Response.json({ data: { token: '  ' } });
  });

  await assert.rejects(
    startEmailRegistration({
      email: 'user@example.com',
      displayName: 'Nguyễn Văn A',
      password: 'strong-pass-123',
      consent: {
        termsAccepted: true,
        healthDataProcessingAccepted: true,
        nonDiagnosticAcknowledged: true,
        adultConfirmed: true,
        termsVersion: 'v1',
      },
    }),
    /CSRF token was missing/,
  );
  assert.deepEqual(paths, ['/api/v1/csrf']);
});

test('login reads the authenticated role and current terms state from the session API', async (t) => {
  const calls: string[] = [];
  const session = {
    id: '00000000-0000-4000-8000-000000000011',
    email: 'expert@example.test',
    displayName: 'Chuyên gia',
    roles: ['CONTENT_EXPERT', 'USER'],
    currentTermsVersion: 'v2',
    currentTermsAccepted: false,
  };
  t.mock.method(globalThis, 'fetch', async (input: FetchInput, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    calls.push(`${init?.method ?? 'GET'} ${url.pathname}`);
    if (url.pathname === '/api/v1/csrf') {
      return Response.json({ data: { token: 'csrf-login' } });
    }
    if (url.pathname.endsWith('/login')) {
      assert.deepEqual(JSON.parse(String(init?.body)), {
        email: 'expert@example.test',
        password: 'correct-password',
      });
      assert.equal(new Headers(init?.headers).get('X-XSRF-TOKEN'), 'csrf-login');
      return Response.json({ data: { userId: session.id, email: session.email } });
    }
    assert.equal(url.pathname, '/api/v1/accounts/me/session');
    assert.equal(init?.credentials, 'include');
    return Response.json({ data: session });
  });

  await login({ email: session.email, password: 'correct-password' });
  assert.deepEqual(await getAccountSession(), { data: session });
  assert.deepEqual(calls, [
    'GET /api/v1/csrf',
    'POST /api/v1/accounts/login',
    'GET /api/v1/accounts/me/session',
  ]);
});

test('password recovery and consent mutations use the accounts endpoints with CSRF', async (t) => {
  const calls: Array<{ path: string; method: string; body: unknown; csrf: string | null }> = [];
  t.mock.method(globalThis, 'fetch', async (input: FetchInput, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    if (url.pathname === '/api/v1/csrf') {
      return Response.json({ data: { token: 'csrf-account' } });
    }
    calls.push({
      path: url.pathname,
      method: init?.method ?? 'GET',
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
      csrf: new Headers(init?.headers).get('X-XSRF-TOKEN'),
    });
    return Response.json({
      data: { message: 'Nếu email được đăng ký, mã khôi phục sẽ được gửi.' },
    });
  });

  const consent = {
    termsAccepted: true,
    healthDataProcessingAccepted: true,
    nonDiagnosticAcknowledged: true,
    adultConfirmed: true,
    termsVersion: 'v2',
  } as const;
  await requestPasswordRecovery({ email: 'user@example.test' });
  await resetPassword({
    email: 'user@example.test',
    code: '123456',
    newPassword: 'new-password-123',
  });
  await acceptCurrentTerms(consent);
  await logout();

  assert.deepEqual(
    calls.map(({ method, path }) => `${method} ${path}`),
    [
      'POST /api/v1/accounts/forgot-password',
      'POST /api/v1/accounts/reset-password',
      'POST /api/v1/accounts/me/consent',
      'POST /api/v1/accounts/logout',
    ],
  );
  assert.ok(calls.every((call) => call.csrf === 'csrf-account'));
  assert.deepEqual(calls[0]?.body, { email: 'user@example.test' });
  assert.deepEqual(calls[1]?.body, {
    email: 'user@example.test',
    code: '123456',
    newPassword: 'new-password-123',
  });
  assert.deepEqual(calls[2]?.body, consent);
});

test('session lookup rotates a valid refresh cookie after an expired access token', async (t) => {
  const calls: string[] = [];
  let sessionLookups = 0;
  t.mock.method(globalThis, 'fetch', async (input: FetchInput, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    calls.push(`${init?.method ?? 'GET'} ${url.pathname}`);
    if (url.pathname === '/api/v1/csrf') {
      return Response.json({ data: { token: 'csrf-refresh' } });
    }
    if (url.pathname.endsWith('/refresh')) {
      assert.equal(new Headers(init?.headers).get('X-XSRF-TOKEN'), 'csrf-refresh');
      return Response.json({ data: { userId: 'session-user' } });
    }
    sessionLookups += 1;
    if (sessionLookups === 1) {
      return Response.json(
        { error: { code: 'SESSION_INVALID', message: 'Phiên hết hạn.', requestId: 'req-1' } },
        { status: 401 },
      );
    }
    return Response.json({
      data: {
        id: 'session-user',
        email: 'user@example.test',
        displayName: 'Tài khoản',
        roles: ['USER'],
        currentTermsVersion: 'v1',
        currentTermsAccepted: true,
      },
    });
  });

  const result = await getAccountSession();
  assert.equal(result.data.currentTermsAccepted, true);
  assert.deepEqual(calls, [
    'GET /api/v1/accounts/me/session',
    'GET /api/v1/csrf',
    'POST /api/v1/accounts/refresh',
    'GET /api/v1/accounts/me/session',
  ]);
});

test('accepting current terms refreshes an expired access token and retries once', async (t) => {
  const calls: string[] = [];
  let consentRequests = 0;
  t.mock.method(globalThis, 'fetch', async (input: FetchInput, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    const method = init?.method ?? 'GET';
    calls.push(`${method} ${url.pathname}`);
    if (url.pathname === '/api/v1/csrf') {
      return Response.json({ data: { token: 'csrf-consent' } });
    }
    if (url.pathname === '/api/v1/accounts/me/consent') {
      consentRequests += 1;
      if (consentRequests === 1) {
        return Response.json(
          { error: { code: 'SESSION_INVALID', message: 'Phiên hết hạn.', requestId: 'req-1' } },
          { status: 401 },
        );
      }
      return Response.json({ data: null });
    }
    assert.equal(url.pathname, '/api/v1/accounts/refresh');
    return Response.json({ data: { userId: 'session-user' } });
  });

  await acceptCurrentTerms({
    termsAccepted: true,
    healthDataProcessingAccepted: true,
    nonDiagnosticAcknowledged: true,
    adultConfirmed: true,
    termsVersion: 'v2',
  });

  assert.equal(consentRequests, 2);
  assert.deepEqual(calls, [
    'GET /api/v1/csrf',
    'POST /api/v1/accounts/me/consent',
    'GET /api/v1/csrf',
    'POST /api/v1/accounts/refresh',
    'GET /api/v1/csrf',
    'POST /api/v1/accounts/me/consent',
  ]);
});

test('a failed refresh stops the original request retry', async (t) => {
  let consentRequests = 0;
  let refreshRequests = 0;
  t.mock.method(globalThis, 'fetch', async (input: FetchInput) => {
    const url = new URL(String(input), 'http://localhost');
    if (url.pathname === '/api/v1/csrf') {
      return Response.json({ data: { token: 'csrf-expired' } });
    }
    if (url.pathname === '/api/v1/accounts/me/consent') {
      consentRequests += 1;
      return Response.json(
        { error: { code: 'SESSION_INVALID', message: 'Phiên hết hạn.', requestId: 'req-2' } },
        { status: 401 },
      );
    }
    refreshRequests += 1;
    return Response.json(
      { error: { code: 'REFRESH_TOKEN_INVALID', message: 'Phiên hết hạn.', requestId: 'req-3' } },
      { status: 401 },
    );
  });

  await assert.rejects(
    acceptCurrentTerms({
      termsAccepted: true,
      healthDataProcessingAccepted: true,
      nonDiagnosticAcknowledged: true,
      adultConfirmed: true,
      termsVersion: 'v2',
    }),
    (error: unknown) => error instanceof ApiError && error.status === 401,
  );
  assert.equal(consentRequests, 1);
  assert.equal(refreshRequests, 1);
});

test('OAuth client configuration exposes provider identifiers without server secrets', async (t) => {
  const config = { googleClientId: 'google-client-id', facebookAppId: 'facebook-app-id' };
  t.mock.method(globalThis, 'fetch', async (input: FetchInput, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    assert.equal(url.pathname, '/api/v1/accounts/oauth/config');
    assert.equal(init?.method, undefined);
    assert.equal(init?.credentials, 'include');
    return Response.json({ data: config });
  });

  assert.deepEqual(await getOAuthClientConfiguration(), { data: config });
});

test('OAuth sign-in sends provider tokens and optional signup consent with CSRF', async (t) => {
  const calls: Array<{ body: unknown; csrf: string | null }> = [];
  t.mock.method(globalThis, 'fetch', async (input: FetchInput, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    if (url.pathname === '/api/v1/csrf') {
      return Response.json({ data: { token: 'csrf-oauth' } });
    }
    assert.equal(url.pathname, '/api/v1/accounts/oauth');
    calls.push({
      body: JSON.parse(String(init?.body)),
      csrf: new Headers(init?.headers).get('X-XSRF-TOKEN'),
    });
    return Response.json({ data: { userId: 'oauth-user' } });
  });

  const consent = {
    termsAccepted: true,
    healthDataProcessingAccepted: true,
    nonDiagnosticAcknowledged: true,
    adultConfirmed: true,
    termsVersion: 'v2',
  } as const;
  await oauthSignIn({ provider: 'GOOGLE', token: 'google-id-token' });
  await oauthSignIn({ provider: 'FACEBOOK', token: 'facebook-access-token', consent });

  assert.deepEqual(calls, [
    { body: { provider: 'GOOGLE', token: 'google-id-token' }, csrf: 'csrf-oauth' },
    {
      body: { provider: 'FACEBOOK', token: 'facebook-access-token', consent },
      csrf: 'csrf-oauth',
    },
  ]);
});
