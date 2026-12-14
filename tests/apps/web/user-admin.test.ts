import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ApiError,
  createAdminRole,
  getAdminAuditLogs,
  getAdminUsers,
} from '../../../apps/web/src/lib/api';
import {
  accountRolesForDisplay,
  adminErrorMessage,
  formatAdminDate,
  formatAdminDateTime,
} from '../../../apps/web/src/modules/backoffice/user-admin-format';

type FetchInput = Parameters<typeof fetch>[0];

describe('user administration display helpers', () => {
  it('does not display the guest role on registered accounts', () => {
    assert.deepEqual(accountRolesForDisplay(['GUEST', 'USER', 'ADMIN']), ['USER', 'ADMIN']);
  });

  it('formats server timestamps as dd/mm/yyyy with a 24-hour time', () => {
    const formatted = formatAdminDateTime('2026-12-01T04:05:00Z');
    assert.match(formatted, /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/);
    const time = formatted.slice(-5);
    assert.ok(Number(time.slice(0, 2)) < 24);
    assert.equal(formatAdminDateTime('invalid timestamp'), 'invalid timestamp');
    assert.equal(formatAdminDate('2026-12-01T18:00:00Z'), '02/12/2026');
    assert.equal(formatAdminDate('invalid timestamp'), 'invalid timestamp');
  });

  it('shows the common API error message instead of a generic success or raw error', () => {
    const error = new ApiError(
      403,
      'ACCESS_DENIED',
      'Bạn không có quyền thực hiện yêu cầu này.',
      'req-18',
    );
    assert.equal(adminErrorMessage(error, 'Không thể cập nhật.'), error.message);
    assert.equal(
      adminErrorMessage(new Error('internal failure'), 'Không thể cập nhật.'),
      'Không thể cập nhật.',
    );
  });
});

it('searches users using the existing paginated accounts contract', async (t) => {
  const expected = {
    items: [
      {
        id: 'user-1',
        email: 'member@example.test',
        displayName: 'Người dùng',
        status: 'ACTIVE',
        roles: ['USER'],
        createdAt: '2026-12-01T04:05:00Z',
      },
    ],
    page: 1,
    size: 20,
    total: 21,
  };
  t.mock.method(globalThis, 'fetch', async (input: FetchInput, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    assert.equal(url.pathname, '/api/v1/accounts/users');
    assert.deepEqual(
      [...url.searchParams],
      [
        ['q', 'member'],
        ['status', 'ACTIVE'],
        ['role', 'USER'],
        ['page', '1'],
        ['size', '20'],
      ],
    );
    assert.equal(init?.method, undefined);
    return Response.json({ data: expected });
  });

  assert.deepEqual(
    await getAdminUsers({
      q: ' member ',
      status: 'ACTIVE',
      role: 'USER',
      page: 1,
      size: 20,
    }),
    { data: expected },
  );
});

it('loads filtered audit logs using the paginated accounts contract', async (t) => {
  const expected = {
    items: [
      {
        id: 'audit-1',
        actorUserId: 'admin-1',
        action: 'USER_STATUS_CHANGED',
        targetType: 'USER',
        targetId: 'user-2',
        details: { from: 'ACTIVE', to: 'LOCKED' },
        createdAt: '2026-12-01T04:05:00Z',
      },
    ],
    page: 0,
    size: 4,
    total: 1,
  };
  t.mock.method(globalThis, 'fetch', async (input: FetchInput) => {
    const url = new URL(String(input), 'http://localhost');
    assert.equal(url.pathname, '/api/v1/accounts/audit-logs');
    assert.deepEqual(
      [...url.searchParams],
      [
        ['action', 'USER_STATUS_CHANGED'],
        ['targetType', 'USER'],
        ['targetId', 'user-2'],
        ['page', '0'],
        ['size', '4'],
      ],
    );
    return Response.json({ data: expected });
  });

  assert.deepEqual(
    await getAdminAuditLogs({
      action: ' USER_STATUS_CHANGED ',
      targetType: 'USER',
      targetId: 'user-2',
      page: 0,
      size: 4,
    }),
    { data: expected },
  );
});

it('sends CSRF-protected role writes and surfaces the shared error envelope', async (t) => {
  const calls: string[] = [];
  t.mock.method(globalThis, 'fetch', async (input: FetchInput, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    calls.push(`${init?.method ?? 'GET'} ${url.pathname}`);
    if (url.pathname === '/api/v1/csrf') {
      return Response.json({ data: { token: 'csrf-user-admin' } });
    }
    assert.equal(url.pathname, '/api/v1/accounts/roles');
    assert.equal(init?.method, 'POST');
    assert.equal(new Headers(init?.headers).get('X-XSRF-TOKEN'), 'csrf-user-admin');
    assert.deepEqual(JSON.parse(String(init?.body)), {
      key: 'REPORT_VIEWER',
      name: 'Người xem báo cáo',
      description: '',
      permissions: ['PERM_SYSTEM_STATS_VIEW'],
    });
    return Response.json(
      {
        error: {
          code: 'ACCESS_DENIED',
          message: 'Bạn không có quyền thực hiện yêu cầu này.',
          requestId: 'req-admin-1',
        },
      },
      { status: 403 },
    );
  });

  await assert.rejects(
    createAdminRole({
      key: 'REPORT_VIEWER',
      name: 'Người xem báo cáo',
      description: '',
      permissions: ['PERM_SYSTEM_STATS_VIEW'],
    }),
    (error: unknown) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 403);
      assert.equal(error.code, 'ACCESS_DENIED');
      assert.equal(error.message, 'Bạn không có quyền thực hiện yêu cầu này.');
      assert.equal(error.requestId, 'req-admin-1');
      return true;
    },
  );
  assert.deepEqual(calls, ['GET /api/v1/csrf', 'POST /api/v1/accounts/roles']);
});
