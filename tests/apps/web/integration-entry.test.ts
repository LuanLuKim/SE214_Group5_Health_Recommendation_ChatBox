import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  authenticateProvider,
  providerError,
} from '../../../apps/web/src/modules/accounts/oauth-flow';
import { ApiError } from '../../../apps/web/src/lib/api';
import { workspaceLinks } from '../../../apps/web/src/modules/backoffice/backoffice-navigation';
import { resolveView, requiredBackOfficeRole } from '../../../apps/web/src/routes';

const google = { provider: 'GOOGLE', token: 'test-credential' } as const;
const consent = {
  termsVersion: 'v3',
  adultConfirmed: true,
  termsAccepted: true,
  healthDataProcessingAccepted: true,
  nonDiagnosticAcknowledged: true,
} as const;
const session = {
  id: 'user',
  displayName: 'Test',
  email: 'user@example.test',
  roles: ['USER'],
  currentTermsAccepted: true,
  currentTermsVersion: 'v3',
};

test('Google registration asks for current consent before opening the new session', async (t) => {
  const posts: unknown[] = [];
  let reads = 0;
  t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(String(input), 'http://localhost').pathname;
    if (path.endsWith('/csrf')) return Response.json({ data: { token: 'test-xsrf' } });
    if (path.endsWith('/me/session')) {
      reads++;
      return Response.json({ data: session });
    }
    assert.equal(path, '/api/v1/accounts/oauth');
    assert.equal(new Headers(init?.headers).get('X-XSRF-TOKEN'), 'test-xsrf');
    posts.push(JSON.parse(String(init?.body)));
    return posts.length === 1
      ? Response.json(
          { error: { requestId: 'test-request', code: 'CONSENT_REQUIRED', message: 'terms' } },
          { status: 400 },
        )
      : Response.json({ data: { userId: 'user' } });
  });
  assert.deepEqual(await authenticateProvider(google), { kind: 'consent' });
  assert.equal(reads, 0);
  assert.deepEqual(await authenticateProvider({ ...google, consent }), {
    kind: 'authenticated',
    session,
  });
  assert.deepEqual(posts, [google, { ...google, consent }]);
  assert.equal(reads, 1);
});

test('existing Google identities open their session without resubmitting signup consent', async (t) => {
  const calls: string[] = [];
  t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL) => {
    const path = new URL(String(input), 'http://localhost').pathname;
    calls.push(path);
    return Response.json({
      data: path.endsWith('/csrf')
        ? { token: 'test-xsrf' }
        : path.endsWith('/oauth')
          ? { userId: 'user' }
          : session,
    });
  });
  assert.deepEqual(await authenticateProvider(google), { kind: 'authenticated', session });
  assert.deepEqual(calls, [
    '/api/v1/csrf',
    '/api/v1/accounts/oauth',
    '/api/v1/accounts/me/session',
  ]);
});

test('duplicate emails and provider failures stop before a session is requested', async (t) => {
  let code = 'EMAIL_ALREADY_REGISTERED';
  t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL) => {
    const path = new URL(String(input), 'http://localhost').pathname;
    if (path.endsWith('/csrf')) return Response.json({ data: { token: 'test-xsrf' } });
    assert.equal(path, '/api/v1/accounts/oauth');
    return Response.json(
      { error: { requestId: 'test-request', code, message: 'Provider error' } },
      { status: 409 },
    );
  });
  await assert.rejects(
    authenticateProvider(google),
    (e) => e instanceof ApiError && /mật khẩu/.test(providerError(e)),
  );
  code = 'OAUTH_VERIFICATION_FAILED';
  await assert.rejects(
    authenticateProvider(google),
    (e) => e instanceof ApiError && e.code === code,
  );
  code = 'CONSENT_REQUIRED';
  await assert.rejects(
    authenticateProvider({ ...google, consent }),
    (e) => e instanceof ApiError && e.code === code,
  );
});

test('each workspace links to its own three guarded destinations only', () => {
  for (const role of ['CONTENT_EXPERT', 'ADMIN'] as const) {
    assert.deepEqual(workspaceLinks(['USER'], role), []);
    const links = workspaceLinks([role], role);
    assert.equal(links.length, 3);
    assert.deepEqual(workspaceLinks(['ADMIN', 'CONTENT_EXPERT'], role), links);
    for (const item of links) {
      assert.equal(resolveView(item.href), item.view);
      assert.equal(requiredBackOfficeRole(item.view), role);
    }
  }
});

test('the original UC-19 link uses the same admin guard as the dashboard', () => {
  assert.equal(resolveView('#health'), 'health');
  assert.equal(resolveView('#health?view=statistics'), resolveView('#admin/statistics'));
  assert.equal(requiredBackOfficeRole(resolveView('#health?view=statistics')), 'ADMIN');
});
