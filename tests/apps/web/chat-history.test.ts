import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ApiError } from '../../../apps/web/src/lib/api';
import ChatPage from '../../../apps/web/src/modules/chat/Page';
import {
  ChatDeleteConfirmModal,
  ChatHistoryDetailPanel,
  ChatHistoryListPanel,
} from '../../../apps/web/src/modules/chat/ChatHistoryView';
import {
  deleteChatSession,
  fetchChatSession,
  fetchChatSessions,
} from '../../../apps/web/src/modules/chat/chat-api';
import {
  buildChatRouteHash,
  describeHistoryDeleteError,
  describeHistoryListError,
  describeHistorySessionError,
  formatDateTimeDdMmYyyy24h,
  formatSessionSummary,
  formatSessionTitle,
  mapSessionMessagesToTurns,
  parseChatRoute,
  sortSessionsNewestFirst,
} from '../../../apps/web/src/modules/chat/chat-state';
import type { ChatSessionSummary } from '../../../apps/web/src/modules/chat/chat-types';

const SAMPLE_SESSIONS: ChatSessionSummary[] = [
  {
    id: 'sess-oldest',
    userId: 'user-1',
    createdAt: '2026-11-26T07:05:00Z',
    messageCount: 2,
    lastMessageAt: '2026-11-26T07:05:00Z',
  },
  {
    id: 'sess-newest',
    userId: 'user-1',
    createdAt: '2026-11-29T02:00:00Z',
    messageCount: 4,
    lastMessageAt: '2026-11-29T02:41:00Z',
  },
  {
    id: 'sess-middle',
    userId: 'user-1',
    createdAt: '2026-11-28T11:20:00Z',
    messageCount: 0,
    lastMessageAt: null,
  },
];

test('parseChatRoute and buildChatRouteHash handle UC-06 and UC-09 hash routes', () => {
  assert.deepEqual(parseChatRoute(''), { mode: 'chat' });
  assert.deepEqual(parseChatRoute('#chat'), { mode: 'chat' });
  assert.deepEqual(parseChatRoute('#chat?view=history'), { mode: 'history' });
  assert.deepEqual(parseChatRoute('#chat?session=abc-123'), {
    mode: 'session',
    sessionId: 'abc-123',
  });
  assert.deepEqual(parseChatRoute('#chat?view=history&session=abc-123'), {
    mode: 'session',
    sessionId: 'abc-123',
  });
  assert.deepEqual(parseChatRoute('#chat?session=%20%20'), { mode: 'chat' });
  assert.deepEqual(parseChatRoute('#chat?session=id%20with%2Fslash'), {
    mode: 'session',
    sessionId: 'id with/slash',
  });
  assert.deepEqual(parseChatRoute('#knowledge?view=history'), { mode: 'chat' });

  assert.equal(buildChatRouteHash({ mode: 'chat' }), '#chat');
  assert.equal(buildChatRouteHash({ mode: 'history' }), '#chat?view=history');
  assert.equal(
    buildChatRouteHash({ mode: 'session', sessionId: 'id/with space' }),
    '#chat?session=id%2Fwith%20space',
  );
});

test('NFR-22 datetime formatting, newest-first sorting, titles, and summaries', () => {
  assert.equal(formatDateTimeDdMmYyyy24h(null), '');
  assert.equal(formatDateTimeDdMmYyyy24h(undefined), '');
  assert.equal(formatDateTimeDdMmYyyy24h('not-a-date'), '');

  const localMorning = new Date(2026, 10, 29, 9, 41);
  assert.equal(formatDateTimeDdMmYyyy24h(localMorning.toISOString()), '29/11/2026 · 09:41');
  const localEvening = new Date(2026, 10, 28, 18, 5);
  assert.equal(formatDateTimeDdMmYyyy24h(localEvening.toISOString()), '28/11/2026 · 18:05');

  const sorted = sortSessionsNewestFirst(SAMPLE_SESSIONS);
  assert.deepEqual(
    sorted.map((item) => item.id),
    ['sess-newest', 'sess-middle', 'sess-oldest'],
  );
  // Does not mutate original array
  assert.equal(SAMPLE_SESSIONS[0]?.id, 'sess-oldest');

  assert.equal(formatSessionTitle(0, 3), 'Cuộc trò chuyện 03');
  assert.equal(formatSessionTitle(1, 3), 'Cuộc trò chuyện 02');
  assert.equal(formatSessionTitle(2, 3), 'Cuộc trò chuyện 01');
  assert.equal(formatSessionTitle(5, 3), 'Cuộc trò chuyện 01');

  assert.equal(formatSessionSummary(0), 'Chưa có tin nhắn');
  assert.equal(formatSessionSummary(4), '4 tin nhắn');
});

test('fetchChatSessions and fetchChatSession call real endpoints with cookies and preserve error envelopes', async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; init: RequestInit | undefined }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    calls.push({ url, init });
    if (url.endsWith('/api/v1/chat/sessions')) {
      return new Response(JSON.stringify({ data: SAMPLE_SESSIONS }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.endsWith('/api/v1/chat/sessions/sess-1%2Fcheck')) {
      return new Response(JSON.stringify({ data: SAMPLE_SESSIONS[1] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.endsWith('/api/v1/chat/sessions/other-user-sess')) {
      return new Response(
        JSON.stringify({
          error: {
            code: 'NOT_FOUND',
            message: 'Không tìm thấy phiên hội thoại.',
            requestId: 'req-404-hist',
          },
        }),
        { status: 404, headers: { 'Content-Type': 'application/json' } },
      );
    }
    throw new Error(`Unexpected URL: ${url}`);
  }) as typeof fetch;

  try {
    const list = await fetchChatSessions();
    assert.equal(list.length, 3);
    assert.equal(calls[0]?.init?.credentials, 'include');
    assert.equal((calls[0]?.init?.headers as Record<string, string>)['Accept'], 'application/json');

    const one = await fetchChatSession('sess-1/check');
    assert.equal(one.id, 'sess-newest');
    assert.equal(calls[1]?.init?.credentials, 'include');

    await assert.rejects(
      () => fetchChatSession('other-user-sess'),
      (err: unknown) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.status, 404);
        assert.equal(err.code, 'NOT_FOUND');
        assert.equal(err.requestId, 'req-404-hist');
        return true;
      },
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('deleteChatSession fetches CSRF token, sends X-XSRF-TOKEN, and rejects with envelope on failure', async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; init: RequestInit | undefined }> = [];
  let failDelete = false;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    calls.push({ url, init });
    if (url.endsWith('/api/v1/csrf')) {
      return new Response(JSON.stringify({ data: { token: 'csrf-del-999' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.endsWith('/api/v1/chat/sessions/sess-del-1')) {
      if (failDelete) {
        return new Response(
          JSON.stringify({
            error: {
              code: 'INTERNAL_ERROR',
              message: 'Lỗi máy chủ khi xóa phiên.',
              requestId: 'req-del-500',
            },
          }),
          { status: 500, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ data: null }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    throw new Error(`Unexpected URL: ${url}`);
  }) as typeof fetch;

  try {
    await deleteChatSession('sess-del-1');
    assert.equal(calls.length, 2);
    assert.ok(calls[0]?.url.endsWith('/api/v1/csrf'));
    assert.ok(calls[1]?.url.endsWith('/api/v1/chat/sessions/sess-del-1'));
    assert.equal(calls[1]?.init?.method, 'DELETE');
    assert.equal(calls[1]?.init?.credentials, 'include');
    assert.equal(
      (calls[1]?.init?.headers as Record<string, string>)['X-XSRF-TOKEN'],
      'csrf-del-999',
    );

    failDelete = true;
    await assert.rejects(
      () => deleteChatSession('sess-del-1'),
      (err: unknown) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.status, 500);
        assert.equal(err.code, 'INTERNAL_ERROR');
        assert.equal(err.requestId, 'req-del-500');
        return true;
      },
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('history error classifiers cover auth, consent, TC-09-05 access denied/not found, CSRF, and retryable errors', () => {
  // List errors
  const list401 = describeHistoryListError(
    new ApiError(401, 'UNAUTHORIZED', 'Cần đăng nhập', 'r-1'),
  );
  assert.equal(list401.kind, 'auth');
  assert.equal(list401.actionHref, '#login');
  assert.equal(list401.canRetry, false);

  const listConsent = describeHistoryListError(
    new ApiError(403, 'HEALTH_CONSENT_REQUIRED', 'Chưa đồng ý điều khoản', 'r-2'),
  );
  assert.equal(listConsent.kind, 'consent');
  assert.equal(listConsent.actionType, 'recheck-consent');
  assert.equal(listConsent.canRetry, false);

  const list500 = describeHistoryListError(
    new ApiError(500, undefined, 'Không thể tải dữ liệu. Vui lòng thử lại.', 'r-3'),
  );
  assert.equal(list500.kind, 'retryable');
  assert.equal(list500.title, 'Chưa tải được lịch sử');
  assert.equal(list500.message, 'Hãy thử tải lại danh sách.');
  assert.equal(list500.canRetry, true);

  // Session open errors (TC-09-05)
  for (const err of [
    new ApiError(404, 'NOT_FOUND', 'Không tìm thấy phiên hội thoại.', 'r-404'),
    new ApiError(400, 'INVALID_REQUEST', 'ID không đúng định dạng UUID.', 'r-400'),
    new ApiError(403, 'ACCESS_DENIED', 'Forbidden', 'r-403'),
  ]) {
    const view = describeHistorySessionError(err);
    assert.equal(view.kind, 'not_found');
    assert.equal(view.title, 'Không thể mở cuộc trò chuyện');
    assert.equal(view.message, 'Phiên không còn tồn tại hoặc bạn không có quyền truy cập.');
    assert.equal(view.canRetry, false);
  }

  const session503 = describeHistorySessionError(new TypeError('Failed to fetch'));
  assert.equal(session503.kind, 'retryable');
  assert.equal(session503.title, 'Chưa tải được cuộc trò chuyện');
  assert.equal(session503.canRetry, true);

  // Delete errors
  const delCsrf = describeHistoryDeleteError(
    new ApiError(403, 'CSRF_INVALID', 'Token CSRF hết hạn.', 'r-csrf'),
  );
  assert.equal(delCsrf.kind, 'retryable');
  assert.equal(delCsrf.title, 'Chưa xóa được cuộc trò chuyện');
  assert.equal(delCsrf.canRetry, true);

  const del500 = describeHistoryDeleteError(
    new ApiError(500, 'INTERNAL_ERROR', 'Lỗi nội bộ', 'r-del-500'),
  );
  assert.equal(del500.kind, 'retryable');
  assert.equal(del500.message, 'Phiên vẫn còn trong lịch sử. Bạn có thể thử lại.');
  assert.equal(del500.canRetry, true);

  const del404 = describeHistoryDeleteError(
    new ApiError(404, 'NOT_FOUND', 'Không tìm thấy phiên hội thoại.', 'r-del-404'),
  );
  assert.equal(del404.kind, 'not_found');
  assert.equal(del404.canRetry, false);
});

test('ChatPage enables Lịch sử link pointing to #chat?view=history', () => {
  const html = renderToStaticMarkup(createElement(ChatPage));
  assert.ok(html.includes('href="#chat?view=history"'));
  assert.ok(html.includes('>Lịch sử<'));
  assert.ok(!html.includes('Lịch sử hội thoại (UC-09) sẽ được kích hoạt ở giai đoạn tiếp theo'));
});

test('ChatHistoryListPanel renders loading, empty (TC-09-01), error, populated (TC-09-02), delete success (TC-09-04), and delete failed states', () => {
  const noop = () => {};
  const sorted = sortSessionsNewestFirst(SAMPLE_SESSIONS);

  // Loading
  const loadingHtml = renderToStaticMarkup(
    createElement(ChatHistoryListPanel, {
      sessions: [],
      loading: true,
      error: null,
      deleteSuccess: false,
      deleteError: null,
      onOpenSession: noop,
      onRequestDelete: noop,
    }),
  );
  assert.ok(loadingHtml.includes('Đang tải lịch sử...'));
  assert.ok(loadingHtml.includes('Đang lấy danh sách cuộc trò chuyện của bạn.'));

  // Empty (TC-09-01)
  const emptyHtml = renderToStaticMarkup(
    createElement(ChatHistoryListPanel, {
      sessions: [],
      loading: false,
      error: null,
      deleteSuccess: false,
      deleteError: null,
      onOpenSession: noop,
      onRequestDelete: noop,
    }),
  );
  assert.ok(emptyHtml.includes('Bạn chưa có cuộc trò chuyện nào.'));
  assert.ok(emptyHtml.includes('Các phiên đã lưu sẽ xuất hiện tại đây.'));
  assert.ok(emptyHtml.includes('Về trò chuyện'));
  assert.ok(emptyHtml.includes('href="#chat"'));

  // List load error
  const errorHtml = renderToStaticMarkup(
    createElement(ChatHistoryListPanel, {
      sessions: [],
      loading: false,
      error: describeHistoryListError(new Error('network')),
      deleteSuccess: false,
      deleteError: null,
      onRetryList: noop,
      onOpenSession: noop,
      onRequestDelete: noop,
    }),
  );
  assert.ok(errorHtml.includes('Chưa tải được lịch sử'));
  assert.ok(errorHtml.includes('Hãy thử tải lại danh sách.'));
  assert.ok(errorHtml.includes('Thử lại'));

  // Populated newest-first list
  const listHtml = renderToStaticMarkup(
    createElement(ChatHistoryListPanel, {
      sessions: sorted,
      loading: false,
      error: null,
      deleteSuccess: false,
      deleteError: null,
      onOpenSession: noop,
      onRequestDelete: noop,
    }),
  );
  const idx03 = listHtml.indexOf('Cuộc trò chuyện 03');
  const idx02 = listHtml.indexOf('Cuộc trò chuyện 02');
  const idx01 = listHtml.indexOf('Cuộc trò chuyện 01');
  assert.ok(idx03 !== -1 && idx02 !== -1 && idx01 !== -1);
  assert.ok(idx03 < idx02 && idx02 < idx01);
  assert.ok(listHtml.includes('4 tin nhắn'));
  assert.ok(listHtml.includes('Chưa có tin nhắn'));
  assert.ok(listHtml.includes('>Mở<'));
  assert.ok(listHtml.includes('>Xóa<'));

  // Delete success banner (TC-09-04)
  const successHtml = renderToStaticMarkup(
    createElement(ChatHistoryListPanel, {
      sessions: sorted.slice(1),
      loading: false,
      error: null,
      deleteSuccess: true,
      deleteError: null,
      onOpenSession: noop,
      onRequestDelete: noop,
    }),
  );
  assert.ok(successHtml.includes('Đã xóa cuộc trò chuyện'));
  assert.ok(successHtml.includes('Danh sách đã cập nhật.'));
  assert.ok(!successHtml.includes('Cuộc trò chuyện 03'));

  // Delete failed keeps all existing sessions visible
  const deleteFailHtml = renderToStaticMarkup(
    createElement(ChatHistoryListPanel, {
      sessions: sorted,
      loading: false,
      error: null,
      deleteSuccess: false,
      deleteError: describeHistoryDeleteError(new ApiError(500, 'ERR', 'Fail', 'req-del-f')),
      onRetryDelete: noop,
      onOpenSession: noop,
      onRequestDelete: noop,
    }),
  );
  assert.ok(deleteFailHtml.includes('Chưa xóa được cuộc trò chuyện'));
  assert.ok(deleteFailHtml.includes('Phiên vẫn còn trong lịch sử. Bạn có thể thử lại.'));
  assert.ok(deleteFailHtml.includes('Thử lại'));
  assert.ok(deleteFailHtml.includes('Cuộc trò chuyện 03'));
  assert.ok(deleteFailHtml.includes('Cuộc trò chuyện 01'));
});

test('ChatHistoryDetailPanel renders loading, reopened session (TC-09-02), retryable error, and not-found/unauthorized (TC-09-05)', () => {
  const noop = () => {};
  const session = SAMPLE_SESSIONS[1]!;
  const turns = mapSessionMessagesToTurns([
    {
      id: 'm-1',
      sessionId: session.id,
      role: 'user',
      content: 'Tôi cần chuẩn bị thông tin gì trước khi đi khám?',
      createdAt: '2026-11-29T02:41:00Z',
    },
    {
      id: 'm-2',
      sessionId: session.id,
      role: 'assistant',
      content: 'Bạn có thể ghi lại thời điểm bắt đầu và diễn tiến.',
      createdAt: '2026-11-29T02:42:00Z',
    },
  ]);

  // Loading
  const loadingHtml = renderToStaticMarkup(
    createElement(ChatHistoryDetailPanel, {
      title: 'Cuộc trò chuyện 03',
      session: null,
      turns: [],
      loading: true,
      error: null,
      deleteError: null,
    }),
  );
  assert.ok(loadingHtml.includes('Đang mở phiên...'));
  assert.ok(loadingHtml.includes('Đang tải nội dung cuộc trò chuyện.'));
  assert.ok(loadingHtml.includes('Về danh sách'));
  assert.ok(!loadingHtml.includes('Xóa phiên'));

  // Loaded
  const detailHtml = renderToStaticMarkup(
    createElement(ChatHistoryDetailPanel, {
      title: 'Cuộc trò chuyện 03',
      session,
      turns,
      loading: false,
      error: null,
      deleteError: null,
      onRequestDelete: noop,
    }),
  );
  assert.ok(detailHtml.includes('Cuộc trò chuyện 03'));
  assert.ok(detailHtml.includes('Phiên đã lưu'));
  assert.ok(detailHtml.includes('Xóa phiên'));
  assert.ok(detailHtml.includes('Tôi cần chuẩn bị thông tin gì trước khi đi khám?'));
  assert.ok(detailHtml.includes('Bạn có thể ghi lại thời điểm bắt đầu và diễn tiến.'));
  assert.ok(
    detailHtml.includes('Thông tin chỉ để tham khảo và không thay thế tư vấn của nhân viên y tế.'),
  );
  assert.ok(!detailHtml.includes('Hữu ích'));

  // Retryable error
  const errorHtml = renderToStaticMarkup(
    createElement(ChatHistoryDetailPanel, {
      title: 'Cuộc trò chuyện 03',
      session: null,
      turns: [],
      loading: false,
      error: describeHistorySessionError(new Error('network')),
      deleteError: null,
      onRetryDetail: noop,
    }),
  );
  assert.ok(errorHtml.includes('Chưa tải được cuộc trò chuyện'));
  assert.ok(errorHtml.includes('Hãy thử mở lại phiên.'));
  assert.ok(errorHtml.includes('Thử lại'));

  // Not found / no permission (TC-09-05)
  const forbiddenHtml = renderToStaticMarkup(
    createElement(ChatHistoryDetailPanel, {
      title: 'Cuộc trò chuyện 03',
      session: null,
      turns: [],
      loading: false,
      error: describeHistorySessionError(
        new ApiError(404, 'NOT_FOUND', 'Không tìm thấy phiên hội thoại.', 'req-404'),
      ),
      deleteError: null,
      onRetryDetail: noop,
    }),
  );
  assert.ok(forbiddenHtml.includes('Không thể mở cuộc trò chuyện'));
  assert.ok(forbiddenHtml.includes('Phiên không còn tồn tại hoặc bạn không có quyền truy cập.'));
  assert.ok(!forbiddenHtml.includes('Thử lại'));
  assert.ok(!forbiddenHtml.includes('Xóa phiên'));
});

test('ChatDeleteConfirmModal renders confirm (TC-09-03/04) and deleting states', () => {
  const noop = () => {};
  const target = {
    id: 'sess-newest',
    title: 'Cuộc trò chuyện 03',
    timestampLabel: '29/11/2026 · 09:41',
  };

  const confirmHtml = renderToStaticMarkup(
    createElement(ChatDeleteConfirmModal, {
      target,
      deleting: false,
      onCancel: noop,
      onConfirm: noop,
    }),
  );
  assert.ok(confirmHtml.includes('Xóa cuộc trò chuyện này?'));
  assert.ok(confirmHtml.includes('Cuộc trò chuyện 03 · 29/11/2026 · 09:41'));
  assert.ok(
    confirmHtml.includes(
      'Thao tác này xóa vĩnh viễn phiên và các tin nhắn trong phiên. Bạn sẽ không thể khôi phục.',
    ),
  );
  assert.ok(confirmHtml.includes('>Hủy<'));
  assert.ok(confirmHtml.includes('>Xóa vĩnh viễn<'));

  const deletingHtml = renderToStaticMarkup(
    createElement(ChatDeleteConfirmModal, {
      target,
      deleting: true,
      onCancel: noop,
      onConfirm: noop,
    }),
  );
  assert.ok(deletingHtml.includes('Đang xóa cuộc trò chuyện...'));
  assert.ok(deletingHtml.includes('Đang chờ máy chủ xác nhận.'));
  assert.ok(deletingHtml.includes('>Đang xóa...<'));
  assert.ok((deletingHtml.match(/disabled=""/g) ?? []).length === 2);
});
