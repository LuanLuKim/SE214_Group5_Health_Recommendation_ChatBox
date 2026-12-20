import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ApiError } from '../../../apps/web/src/lib/api';
import { ChatFeedbackPanelView } from '../../../apps/web/src/modules/chat/ChatFeedbackPanel';
import { ChatTurnItem } from '../../../apps/web/src/modules/chat/ChatMessageCard';
import { submitChatFeedback } from '../../../apps/web/src/modules/chat/chat-api';
import {
  EMPTY_FEEDBACK_DRAFT,
  FEEDBACK_REASON_OPTIONS,
  HELPFUL_FEEDBACK_REASON,
  MAX_FEEDBACK_NOTE_LENGTH,
  applySseEventToAssistantTurn,
  buildHelpfulFeedbackInput,
  buildUnhelpfulFeedbackInput,
  createTurnPair,
  describeFeedbackError,
  mapSessionMessagesToTurns,
} from '../../../apps/web/src/modules/chat/chat-state';
import type { ChatFeedbackErrorView } from '../../../apps/web/src/modules/chat/chat-types';

test('applySseEventToAssistantTurn extracts assistantMessageId from done event', () => {
  const { assistantTurn } = createTurnPair('Tôi bị sốt', '14:00');
  const afterToken = applySseEventToAssistantTurn(assistantTurn, {
    type: 'token',
    data: 'Bạn nên nghỉ ngơi.',
  });
  const afterDone = applySseEventToAssistantTurn(afterToken, {
    type: 'done',
    data: {
      status: 'COMPLETED',
      assistantMessageId: '  11111111-2222-4333-8444-555555555555  ',
    },
  });

  assert.equal(afterDone.kind, 'completed');
  assert.equal(afterDone.assistantMessageId, '11111111-2222-4333-8444-555555555555');
});

test('mapSessionMessagesToTurns sets assistantMessageId from persisted message id', () => {
  const turns = mapSessionMessagesToTurns([
    {
      id: 'user-uuid-1',
      sessionId: 'session-uuid-1',
      role: 'user',
      content: 'Tôi bị đau đầu',
      createdAt: '2026-12-14T07:00:00Z',
    },
    {
      id: 'assistant-uuid-2',
      sessionId: 'session-uuid-1',
      role: 'assistant',
      content: 'Bạn nên uống đủ nước và theo dõi triệu chứng.',
      createdAt: '2026-12-14T07:01:00Z',
    },
  ]);

  assert.equal(turns.length, 2);
  const assistant = turns[1];
  assert.equal(assistant?.role, 'assistant');
  if (assistant?.role === 'assistant') {
    assert.equal(assistant.assistantMessageId, 'assistant-uuid-2');
    assert.equal(assistant.kind, 'completed');
  }
});

test('buildHelpfulFeedbackInput and buildUnhelpfulFeedbackInput enforce payload rules (TC-08-01..03)', () => {
  assert.deepEqual(buildHelpfulFeedbackInput(), {
    reason: HELPFUL_FEEDBACK_REASON,
    note: '',
    shareConversation: false,
  });

  assert.equal(buildUnhelpfulFeedbackInput(EMPTY_FEEDBACK_DRAFT), null);

  assert.deepEqual(
    buildUnhelpfulFeedbackInput({
      reason: 'INCORRECT',
      note: '  Thông tin chưa chính xác  ',
      shareConversation: true,
    }),
    {
      reason: 'INCORRECT',
      note: 'Thông tin chưa chính xác',
      shareConversation: true,
    },
  );

  const longInput = buildUnhelpfulFeedbackInput({
    reason: 'UNCLEAR',
    note: 'x'.repeat(MAX_FEEDBACK_NOTE_LENGTH + 25),
    shareConversation: false,
  });
  assert.equal(longInput?.note.length, MAX_FEEDBACK_NOTE_LENGTH);
  assert.equal(longInput?.shareConversation, false);

  assert.deepEqual(
    FEEDBACK_REASON_OPTIONS.map((option) => option.label),
    ['Thông tin sai', 'Nguồn không liên quan', 'Khó hiểu', 'Khác'],
  );
});

test('describeFeedbackError maps 401, 403 consent, CSRF, 400, 404, 5xx and network errors', () => {
  const auth = describeFeedbackError(
    new ApiError(401, 'UNAUTHENTICATED', 'Chưa đăng nhập.', 'req-401'),
    'helpful',
  );
  assert.equal(auth.kind, 'auth');
  assert.equal(auth.actionHref, '#login');
  assert.equal(auth.actionLabel, 'Đăng nhập');
  assert.equal(auth.canRetry, false);
  assert.equal(auth.code, 'UNAUTHENTICATED');
  assert.equal(auth.requestId, 'req-401');

  const consent = describeFeedbackError(
    new ApiError(403, 'HEALTH_CONSENT_REQUIRED', 'Cần đồng ý điều khoản.', 'req-consent'),
    'unhelpful',
  );
  assert.equal(consent.kind, 'consent');
  assert.equal(consent.actionType, 'recheck-consent');
  assert.equal(consent.actionLabel, 'Xác nhận điều khoản');
  assert.equal(consent.canRetry, false);

  const csrf = describeFeedbackError(
    new ApiError(403, 'CSRF_INVALID', 'Mã CSRF không hợp lệ.', 'req-csrf'),
    'unhelpful',
  );
  assert.equal(csrf.kind, 'retryable');
  assert.equal(csrf.canRetry, true);
  assert.equal(csrf.code, 'CSRF_INVALID');

  const validation = describeFeedbackError(
    new ApiError(400, 'INVALID_REQUEST', 'Lý do đánh giá không được để trống.', 'req-400'),
    'unhelpful',
  );
  assert.equal(validation.kind, 'validation');
  assert.equal(validation.canRetry, true);
  assert.equal(validation.message, 'Lý do đánh giá không được để trống.');

  const notFound = describeFeedbackError(
    new ApiError(404, 'NOT_FOUND', 'Không tìm thấy tin nhắn.', 'req-404'),
    'helpful',
  );
  assert.equal(notFound.kind, 'not_found');
  assert.equal(notFound.canRetry, false);

  const serverGeneric = describeFeedbackError(
    new ApiError(500, undefined, 'Không thể gửi yêu cầu. Vui lòng thử lại.', 'req-500'),
    'helpful',
  );
  assert.equal(serverGeneric.kind, 'retryable');
  assert.equal(serverGeneric.title, 'Chưa gửi được đánh giá');
  assert.equal(serverGeneric.message, 'Câu trả lời và trạng thái đánh giá trước đó vẫn được giữ.');
  assert.equal(serverGeneric.requestId, 'req-500');

  const network = describeFeedbackError(new TypeError('Failed to fetch'), 'unhelpful');
  assert.equal(network.kind, 'retryable');
  assert.equal(network.title, 'Chưa gửi được phản hồi');
  assert.equal(
    network.message,
    'Lý do, ghi chú và lựa chọn đính kèm vẫn được giữ. Bạn có thể gửi lại.',
  );
  assert.equal(network.canRetry, true);
});

test('submitChatFeedback fetches CSRF token, sends X-XSRF-TOKEN + credentials and propagates errors', async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{
    url: string;
    method: string;
    headers: Headers;
    credentials?: RequestCredentials | undefined;
    body: string;
  }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    const method = init?.method ?? 'GET';
    const headers = new Headers(init?.headers);
    const body = typeof init?.body === 'string' ? init.body : '';
    calls.push({ url, method, headers, credentials: init?.credentials, body });

    if (url === '/api/v1/csrf') {
      return new Response(JSON.stringify({ data: { token: 'csrf-token-uc08' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(
      JSON.stringify({
        data: {
          id: 'fb-1',
          reason: JSON.parse(body).reason,
          note: JSON.parse(body).note,
          sharedQuestion: JSON.parse(body).shareConversation ? 'Câu hỏi' : null,
          sharedAnswer: JSON.parse(body).shareConversation ? 'Câu trả lời' : null,
          createdAt: '2026-12-14T08:00:00Z',
        },
      }),
      { status: 201, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  try {
    // TC-08-01: Helpful
    const helpful = await submitChatFeedback('msg-id/1', buildHelpfulFeedbackInput());
    assert.equal(helpful.reason, 'HELPFUL');
    assert.equal(calls[0]?.url, '/api/v1/csrf');
    assert.equal(calls[1]?.url, '/api/v1/chat/messages/msg-id%2F1/feedback');
    assert.equal(calls[1]?.method, 'POST');
    assert.equal(calls[1]?.headers.get('X-XSRF-TOKEN'), 'csrf-token-uc08');
    assert.equal(calls[1]?.credentials, 'include');
    assert.deepEqual(JSON.parse(calls[1]?.body ?? '{}'), {
      reason: 'HELPFUL',
      note: '',
      shareConversation: false,
    });

    // TC-08-02: Unhelpful with opt-in attachment
    const optIn = await submitChatFeedback('msg-2', {
      reason: 'INCORRECT',
      note: 'Thiếu lưu ý',
      shareConversation: true,
    });
    assert.equal(optIn.sharedQuestion, 'Câu hỏi');
    assert.deepEqual(JSON.parse(calls[3]?.body ?? '{}'), {
      reason: 'INCORRECT',
      note: 'Thiếu lưu ý',
      shareConversation: true,
    });

    // TC-08-03: Unhelpful without attachment
    const noShare = await submitChatFeedback('msg-3', {
      reason: 'UNCLEAR',
      note: 'Khó đọc',
      shareConversation: false,
    });
    assert.equal(noShare.sharedQuestion, null);
    assert.deepEqual(JSON.parse(calls[5]?.body ?? '{}'), {
      reason: 'UNCLEAR',
      note: 'Khó đọc',
      shareConversation: false,
    });

    // Server 500 error envelope must reject (never fake success)
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/v1/csrf') {
        return new Response(JSON.stringify({ data: { token: 'csrf-err' } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(
        JSON.stringify({
          error: {
            code: 'INTERNAL_ERROR',
            message: 'Lỗi lưu phản hồi trên máy chủ.',
            requestId: 'req-fb-500',
          },
        }),
        { status: 500, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    await assert.rejects(
      () => submitChatFeedback('msg-4', buildHelpfulFeedbackInput()),
      (error: unknown) => {
        assert.ok(error instanceof ApiError);
        assert.equal(error.status, 500);
        assert.equal(error.code, 'INTERNAL_ERROR');
        assert.equal(error.message, 'Lỗi lưu phản hồi trên máy chủ.');
        assert.equal(error.requestId, 'req-fb-500');
        return true;
      },
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('ChatFeedbackPanelView renders all 8 Figma states accurately', () => {
  // 1. Default idle with real messageId
  const idleHtml = renderToStaticMarkup(
    createElement(ChatFeedbackPanelView, {
      idPrefix: 'fb-idle',
      hasMessageId: true,
      status: 'idle',
      draft: EMPTY_FEEDBACK_DRAFT,
    }),
  );
  assert.match(idleHtml, /Hữu ích/);
  assert.match(idleHtml, /Chưa hữu ích/);
  assert.doesNotMatch(idleHtml, /disabled=""/);

  // 1b. Idle without messageId keeps buttons disabled
  const disabledHtml = renderToStaticMarkup(
    createElement(ChatFeedbackPanelView, {
      idPrefix: 'fb-no-id',
      hasMessageId: false,
      status: 'idle',
      draft: EMPTY_FEEDBACK_DRAFT,
    }),
  );
  assert.equal((disabledHtml.match(/disabled=""/g) ?? []).length, 2);

  // 2. Submitting helpful
  const submittingHelpfulHtml = renderToStaticMarkup(
    createElement(ChatFeedbackPanelView, {
      idPrefix: 'fb-sub-h',
      hasMessageId: true,
      status: 'submitting_helpful',
      draft: EMPTY_FEEDBACK_DRAFT,
    }),
  );
  assert.match(submittingHelpfulHtml, /Đang gửi\.\.\./);
  assert.match(submittingHelpfulHtml, /Đang gửi lựa chọn Hữu ích\.\.\./);
  assert.match(submittingHelpfulHtml, /chat-rating-button-submitting/);

  // 3. Submitted helpful (hides Chưa hữu ích, shows mint banner)
  const submittedHelpfulHtml = renderToStaticMarkup(
    createElement(ChatFeedbackPanelView, {
      idPrefix: 'fb-ok-h',
      hasMessageId: true,
      status: 'submitted_helpful',
      draft: EMPTY_FEEDBACK_DRAFT,
    }),
  );
  assert.match(submittedHelpfulHtml, /Hữu ích/);
  assert.doesNotMatch(submittedHelpfulHtml, /Chưa hữu ích/);
  assert.match(submittedHelpfulHtml, /Đã tiếp nhận phản hồi/);
  assert.match(submittedHelpfulHtml, /Cảm ơn bạn đã góp ý\./);

  // 4. Error helpful (keeps both buttons, shows envelope + Thử lại)
  const helpfulErr: ChatFeedbackErrorView = {
    kind: 'retryable',
    title: 'Chưa gửi được đánh giá',
    message: 'Câu trả lời và trạng thái đánh giá trước đó vẫn được giữ.',
    code: 'INTERNAL_ERROR',
    requestId: 'req-h-500',
    canRetry: true,
  };
  const errorHelpfulHtml = renderToStaticMarkup(
    createElement(ChatFeedbackPanelView, {
      idPrefix: 'fb-err-h',
      hasMessageId: true,
      status: 'error_helpful',
      draft: EMPTY_FEEDBACK_DRAFT,
      error: helpfulErr,
    }),
  );
  assert.match(errorHelpfulHtml, /Hữu ích/);
  assert.match(errorHelpfulHtml, /Chưa hữu ích/);
  assert.match(errorHelpfulHtml, /Chưa gửi được đánh giá/);
  assert.match(errorHelpfulHtml, /Mã lỗi: INTERNAL_ERROR/);
  assert.match(errorHelpfulHtml, /Mã yêu cầu: req-h-500/);
  assert.match(errorHelpfulHtml, /Thử lại/);

  // 5. Form open empty (default unchecked, Gửi phản hồi disabled)
  const formEmptyHtml = renderToStaticMarkup(
    createElement(ChatFeedbackPanelView, {
      idPrefix: 'fb-form-empty',
      hasMessageId: true,
      status: 'form_open',
      draft: EMPTY_FEEDBACK_DRAFT,
    }),
  );
  assert.match(formEmptyHtml, /Góp ý về câu trả lời/);
  assert.match(formEmptyHtml, /Thông tin sai/);
  assert.match(formEmptyHtml, /Nguồn không liên quan/);
  assert.match(formEmptyHtml, /Khó hiểu/);
  assert.match(formEmptyHtml, /Khác/);
  assert.match(formEmptyHtml, /Ghi chú \(không bắt buộc\)/);
  assert.match(formEmptyHtml, /Nhập ghi chú\.\.\./);
  assert.match(formEmptyHtml, /Đính kèm một cặp hỏi–đáp/);
  assert.match(
    formEmptyHtml,
    /Chỉ cặp hỏi–đáp này được lọc thông tin định danh trước khi chia sẻ với chuyên gia\. Mục này mặc định bỏ chọn\./,
  );
  assert.match(formEmptyHtml, /Hủy/);
  assert.match(formEmptyHtml, /<button[^>]*type="submit"[^>]*disabled=""[^>]*>Gửi phản hồi<\/button>/);

  // 5b. Form open with reason + checked opt-in enables submit and switches privacy copy
  const formCheckedHtml = renderToStaticMarkup(
    createElement(ChatFeedbackPanelView, {
      idPrefix: 'fb-form-checked',
      hasMessageId: true,
      status: 'form_open',
      draft: { reason: 'OTHER', note: 'Ghi chú mẫu', shareConversation: true },
    }),
  );
  assert.match(
    formCheckedHtml,
    /Bạn đồng ý chia sẻ một cặp hỏi–đáp với chuyên gia sau khi lọc thông tin định danh\./,
  );
  assert.doesNotMatch(
    formCheckedHtml,
    /<button[^>]*type="submit"[^>]*disabled=""[^>]*>Gửi phản hồi<\/button>/,
  );

  // 6. Submitting unhelpful
  const submittingUnhelpfulHtml = renderToStaticMarkup(
    createElement(ChatFeedbackPanelView, {
      idPrefix: 'fb-sub-u',
      hasMessageId: true,
      status: 'submitting_unhelpful',
      draft: { reason: 'INCORRECT', note: 'Cần sửa', shareConversation: true },
    }),
  );
  assert.match(submittingUnhelpfulHtml, /Đang gửi phản hồi\.\.\./);
  assert.match(submittingUnhelpfulHtml, /Đang gửi\.\.\./);
  assert.match(submittingUnhelpfulHtml, /<fieldset[^>]*disabled=""/);

  // 7. Submitted unhelpful (collapses form, hides Hữu ích, shows mint banner)
  const submittedUnhelpfulHtml = renderToStaticMarkup(
    createElement(ChatFeedbackPanelView, {
      idPrefix: 'fb-ok-u',
      hasMessageId: true,
      status: 'submitted_unhelpful',
      draft: { reason: 'INCORRECT', note: 'Cần sửa', shareConversation: true },
    }),
  );
  assert.doesNotMatch(submittedUnhelpfulHtml, />Hữu ích</);
  assert.doesNotMatch(submittedUnhelpfulHtml, /Góp ý về câu trả lời/);
  assert.match(submittedUnhelpfulHtml, /Chưa hữu ích/);
  assert.match(submittedUnhelpfulHtml, /Đã tiếp nhận phản hồi/);
  assert.match(submittedUnhelpfulHtml, /Cảm ơn bạn đã góp ý\./);

  // 8. Error unhelpful (keeps form open with draft intact, shows Gửi lại + envelope)
  const unhelpfulErr: ChatFeedbackErrorView = {
    kind: 'retryable',
    title: 'Chưa gửi được phản hồi',
    message: 'Lý do, ghi chú và lựa chọn đính kèm vẫn được giữ. Bạn có thể gửi lại.',
    code: 'AI_TIMEOUT',
    requestId: 'req-u-503',
    canRetry: true,
  };
  const errorUnhelpfulHtml = renderToStaticMarkup(
    createElement(ChatFeedbackPanelView, {
      idPrefix: 'fb-err-u',
      hasMessageId: true,
      status: 'error_unhelpful',
      draft: {
        reason: 'IRRELEVANT_SOURCE',
        note: 'Nguồn chưa sát câu hỏi',
        shareConversation: true,
      },
      error: unhelpfulErr,
    }),
  );
  assert.match(errorUnhelpfulHtml, /Góp ý về câu trả lời/);
  assert.match(
    errorUnhelpfulHtml,
    /<input(?=[^>]*\bchecked="")(?=[^>]*\bvalue="IRRELEVANT_SOURCE")[^>]*>/,
  );
  assert.match(errorUnhelpfulHtml, /Nguồn chưa sát câu hỏi/);
  assert.match(errorUnhelpfulHtml, /Chưa gửi được phản hồi/);
  assert.match(errorUnhelpfulHtml, /Mã lỗi: AI_TIMEOUT/);
  assert.match(errorUnhelpfulHtml, /Mã yêu cầu: req-u-503/);
  assert.match(errorUnhelpfulHtml, /Gửi lại/);
  assert.match(errorUnhelpfulHtml, /Hủy/);
});

test('ChatTurnItem renders enabled UC-08 rating buttons for completed turn with assistantMessageId', () => {
  const html = renderToStaticMarkup(
    createElement(ChatTurnItem, {
      turn: {
        id: 'assistant-turn-1',
        role: 'assistant',
        kind: 'completed',
        timestamp: '14:30',
        text: 'Bạn nên theo dõi thân nhiệt và uống nhiều nước.',
        assistantMessageId: '11111111-2222-4333-8444-555555555555',
        sources: [],
        specialties: [],
        missingFields: [],
      },
    }),
  );

  assert.match(html, /aria-label="Đánh giá câu trả lời"/);
  assert.match(html, />Hữu ích</);
  assert.match(html, />Chưa hữu ích</);
  assert.doesNotMatch(html, /disabled=""/);
});
