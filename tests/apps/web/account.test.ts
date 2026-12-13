import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  ApiError,
  changeAccountPassword,
  confirmAccountDeletion,
  getAccountProfile,
  requestAccountDeletion,
  updateAccountProfile,
} from '../../../apps/web/src/lib/api';
import { AccountProfileSummary } from '../../../apps/web/src/modules/accounts/AccountProfileSummary';
import {
  accountErrorMessage,
  formatAccountDateTime,
} from '../../../apps/web/src/modules/accounts/account-display';
import { CustomerAccountMenu } from '../../../apps/web/src/components/CustomerAccountMenu';

type FetchInput = Parameters<typeof fetch>[0];

test('account profile display includes real fields and a useful empty phone value', () => {
  const html = renderToStaticMarkup(
    createElement(AccountProfileSummary, {
      profile: {
        id: '00000000-0000-4000-8000-000000000010',
        email: 'account@example.com',
        displayName: 'Nguyễn Văn An',
        phoneNumber: null,
        avatarUrl: null,
      },
    }),
  );

  assert.match(html, /Nguyễn Văn An/);
  assert.match(html, /account@example\.com/);
  assert.match(html, /Chưa cập nhật/);
});

test('customer account menu places profile settings beside sign out', () => {
  const html = renderToStaticMarkup(
    createElement(CustomerAccountMenu, {
      session: {
        id: '00000000-0000-4000-8000-000000000010',
        email: 'account@example.com',
        displayName: 'Nguyễn Văn An',
        roles: [],
        currentTermsVersion: 'v1',
        currentTermsAccepted: true,
      },
      error: '',
      logoutPending: false,
      onLogout: () => undefined,
    }),
  );

  assert.match(html, /href="#accounts"/);
  assert.match(html, /Tài khoản cá nhân/);
  assert.match(html, /Đăng xuất/);
});

test('account timestamps use dd/mm/yyyy and 24-hour time', () => {
  assert.equal(formatAccountDateTime(new Date(2026, 11, 13, 23, 5)), '13/12/2026 23:05');
  assert.equal(formatAccountDateTime('not-a-date'), '—');
});

test('account forms preserve API envelope messages and use safe fallbacks for non-API errors', () => {
  const apiError = new ApiError(400, 'INVALID_CODE', 'Mã xác nhận không hợp lệ.', 'req-112');

  assert.equal(accountErrorMessage(apiError, 'Lỗi chung.'), 'Mã xác nhận không hợp lệ.');
  assert.equal(accountErrorMessage(new TypeError('network details'), 'Lỗi chung.'), 'Lỗi chung.');
});

test('account endpoints use the existing CSRF client and backend request contracts', async (t) => {
  const calls: Array<{
    path: string;
    method: string;
    csrf: string | null;
    body: string | undefined;
  }> = [];
  t.mock.method(globalThis, 'fetch', async (input: FetchInput, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    const headers = new Headers(init?.headers);
    calls.push({
      path: url.pathname,
      method: init?.method ?? 'GET',
      csrf: headers.get('X-XSRF-TOKEN'),
      body: typeof init?.body === 'string' ? init.body : undefined,
    });
    if (url.pathname === '/api/v1/csrf') return Response.json({ data: { token: 'csrf-112' } });
    if (url.pathname === '/api/v1/accounts/me') {
      return Response.json({
        data: {
          id: '00000000-0000-4000-8000-000000000010',
          email: 'account@example.com',
          displayName: 'Nguyễn Văn An',
          phoneNumber: null,
          avatarUrl: null,
        },
      });
    }
    return Response.json({ data: null }, { status: 202 });
  });

  assert.equal((await getAccountProfile()).data.email, 'account@example.com');
  await updateAccountProfile({
    displayName: 'Nguyễn Văn Bình',
    phoneNumber: '+84912345678',
    avatarUrl: null,
  });
  await changeAccountPassword({ currentPassword: 'current-pass', newPassword: 'new-password' });
  await requestAccountDeletion();
  await confirmAccountDeletion({ code: '123456' });

  assert.deepEqual(
    calls.map(({ method, path }) => `${method} ${path}`),
    [
      'GET /api/v1/accounts/me',
      'GET /api/v1/csrf',
      'PUT /api/v1/accounts/me',
      'GET /api/v1/csrf',
      'POST /api/v1/accounts/me/change-password',
      'GET /api/v1/csrf',
      'POST /api/v1/accounts/me/deletion-request',
      'GET /api/v1/csrf',
      'POST /api/v1/accounts/confirm-deletion',
    ],
  );
  const writes = calls.filter((call) => call.method === 'POST');
  assert.ok(writes.every((call) => call.csrf === 'csrf-112'));
  assert.deepEqual(JSON.parse(writes[0]?.body ?? '{}'), {
    currentPassword: 'current-pass',
    newPassword: 'new-password',
  });
  assert.equal(writes[1]?.body, undefined);
  assert.deepEqual(JSON.parse(writes[2]?.body ?? '{}'), { code: '123456' });
  const profileUpdate = calls.find((call) => call.method === 'PUT');
  assert.equal(profileUpdate?.csrf, 'csrf-112');
  assert.deepEqual(JSON.parse(profileUpdate?.body ?? '{}'), {
    displayName: 'Nguyễn Văn Bình',
    phoneNumber: '+84912345678',
    avatarUrl: null,
  });
});

test('account deletion displays common API errors without swallowing their request ID', async (t) => {
  t.mock.method(globalThis, 'fetch', async (input: FetchInput) => {
    const url = new URL(String(input), 'http://localhost');
    if (url.pathname === '/api/v1/csrf') return Response.json({ data: { token: 'csrf-112' } });
    return Response.json(
      {
        error: {
          code: 'OTP_INVALID',
          message: 'Mã xác nhận không hợp lệ.',
          requestId: 'delete-request-112',
        },
      },
      { status: 400 },
    );
  });

  await assert.rejects(confirmAccountDeletion({ code: '000000' }), (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.code, 'OTP_INVALID');
    assert.equal(error.message, 'Mã xác nhận không hợp lệ.');
    assert.equal(error.requestId, 'delete-request-112');
    return true;
  });
});
