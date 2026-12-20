import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ApiError } from '../../../apps/web/src/lib/api';
import ChatPage from '../../../apps/web/src/modules/chat/Page';
import { AssistantAnswer, ChatTurnItem } from '../../../apps/web/src/modules/chat/ChatMessageCard';
import {
  consumeSseStream,
  fetchChatSessionMessages,
  parseSseDataLine,
  streamChatMessage,
} from '../../../apps/web/src/modules/chat/chat-api';
import {
  ACCOUNT_SESSION_REFRESH_EVENT,
  applyErrorToAssistantTurn,
  applySseEventToAssistantTurn,
  createTurnPair,
  describeChatError,
  extractSessionIdFromEvent,
  extractUserMessageIdFromEvent,
  finalizeInterruptedStream,
  formatDateDdMmYyyy,
  formatSpecialtyLabel,
  formatTime24h,
  mapSessionMessagesToTurns,
  requestAccountSessionRefresh,
} from '../../../apps/web/src/modules/chat/chat-state';

test('only verified list positions with safe URLs are linked and the exact notice appears once', () => {
  const source = { id: '1', name: 'NHS', url: 'https://www.nhs.uk/', verifiedAt: '2026-12-07' };
  const notice =
    'Lưu ý: Thông tin này chỉ mang tính tham khảo và hỗ trợ giáo dục sức khỏe chung, ' +
    'không thay thế cho chẩn đoán hoặc chỉ định điều trị của bác sĩ chuyên khoa.';
  const text = 'Ý thứ nhất [1], ý tiếp theo [2] [3].\n\n---\n' + notice;
  const html = renderToStaticMarkup(
    createElement(AssistantAnswer, { text, sources: [source, { ...source, url: 'file:///test' }] }),
  );
  assert.equal(html.match(/<a /g)?.length, 1);
  assert.ok(html.includes('href="https://www.nhs.uk/"'));
  assert.ok(html.includes('[2] [3]'));
  assert.ok(!html.includes('---'));
  assert.equal(html.split(notice).length, 2);
  const saved = renderToStaticMarkup(createElement(AssistantAnswer, { text: 'X [1]\n\n---\nY', sources: [] }));
  assert.ok(saved.includes('X [1]\n\n---\nY'));
  assert.ok(!saved.includes('href='));
});

test('parseSseDataLine parses valid SSE JSON events and ignores comments/empty lines', () => {
  assert.equal(parseSseDataLine(''), null);
  assert.equal(parseSseDataLine(': keepalive'), null);
  assert.equal(parseSseDataLine('data: {"type":"token","data":"Xin chào"}')?.type, 'token');
  assert.equal(parseSseDataLine('data: not-json'), null);
});

test('consumeSseStream emits all events across chunk boundaries', async () => {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(
        encoder.encode(
          'data: {"type":"safety","data":{"status":"EVALUATED","careLevel":"ROUTINE_CONSULT","matchedRuleIds":[],"missingFields":[],"specialtyIds":["general_internal"],"sources":[]}}\n\ndata: {"type":"tok',
        ),
      );
      controller.enqueue(
        encoder.encode(
          'en","data":"Bạn nên ghi lại triệu chứng."}\n\ndata: {"type":"done","data":{"status":"COMPLETED"}}\n\n',
        ),
      );
      controller.close();
    },
  });

  const events: string[] = [];
  await consumeSseStream(stream, (ev) => {
    events.push(ev.type);
  });
  assert.deepEqual(events, ['safety', 'token', 'done']);
});

test('NFR-22 formatting uses dd/mm/yyyy and 24-hour HH:mm', () => {
  assert.equal(formatDateDdMmYyyy('2026-03-05T14:30:00Z'), '05/03/2026');
  assert.equal(formatDateDdMmYyyy('invalid-date'), null);
  assert.equal(formatDateDdMmYyyy(undefined), null);
  assert.equal(formatTime24h(new Date(2026, 2, 5, 9, 5)), '09:05');
  assert.equal(formatTime24h(new Date(2026, 2, 5, 21, 40)), '21:40');
});

test('describeChatError distinguishes auth, 403 variants, transient server errors, and network failures', () => {
  const unauth = describeChatError(
    new ApiError(401, 'SESSION_INVALID', 'Phiên đăng nhập không hợp lệ', 'req-1'),
  );
  assert.equal(unauth.title, 'Cần đăng nhập');
  assert.equal(unauth.message, 'Phiên đăng nhập không hợp lệ');
  assert.equal(unauth.canRetry, false);
  assert.equal(unauth.actionHref, '#login');
  assert.equal(unauth.actionLabel, 'Đăng nhập');
  assert.equal(unauth.requestId, 'req-1');

  const unauthPlain = describeChatError(
    new ApiError(401, undefined, 'Dịch vụ AI đang tạm thời gián đoạn.', 'req-1b'),
  );
  assert.equal(unauthPlain.title, 'Cần đăng nhập');
  assert.equal(unauthPlain.message, 'Bạn cần đăng nhập để trò chuyện với trợ lý AI.');
  assert.equal(unauthPlain.canRetry, false);
  assert.equal(unauthPlain.actionHref, '#login');

  const healthConsent = describeChatError(
    new ApiError(
      403,
      'HEALTH_CONSENT_REQUIRED',
      'Bạn cần đồng ý cho phép xử lý dữ liệu sức khỏe để sử dụng chức năng này.',
      'req-2a',
    ),
  );
  assert.equal(healthConsent.title, 'Cần đồng ý xử lý dữ liệu');
  assert.equal(
    healthConsent.message,
    'Bạn cần đồng ý cho phép xử lý dữ liệu sức khỏe để sử dụng chức năng này.',
  );
  assert.equal(healthConsent.canRetry, false);
  assert.equal(healthConsent.actionHref, undefined);
  assert.equal(healthConsent.actionType, 'recheck-consent');
  assert.equal(healthConsent.actionLabel, 'Xác nhận điều khoản');

  const consentTurn = applyErrorToAssistantTurn(
    createTurnPair('Tôi bị đau đầu', '17:00').assistantTurn,
    healthConsent,
  );
  const consentHtml = renderToStaticMarkup(
    createElement(ChatTurnItem, { turn: consentTurn, onRecheckConsent: () => {} }),
  );
  assert.ok(consentHtml.includes('<button'));
  assert.ok(consentHtml.includes('Xác nhận điều khoản'));
  assert.ok(!consentHtml.includes('#accounts'));
  assert.ok(!consentHtml.includes('#home'));

  const dispatchedEvents: string[] = [];
  const originalWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    dispatchEvent: (ev: Event) => {
      dispatchedEvents.push(ev.type);
      return true;
    },
  };
  try {
    requestAccountSessionRefresh();
    assert.deepEqual(dispatchedEvents, [ACCOUNT_SESSION_REFRESH_EVENT]);
  } finally {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
  }

  const consent = describeChatError(
    new ApiError(403, 'CONSENT_REQUIRED', 'Chưa đồng ý xử lý dữ liệu', 'req-2b'),
  );
  assert.equal(consent.title, 'Cần đồng ý xử lý dữ liệu');
  assert.equal(consent.canRetry, false);
  assert.equal(consent.actionHref, undefined);
  assert.equal(consent.actionType, 'recheck-consent');
  assert.equal(consent.actionLabel, 'Xác nhận điều khoản');

  const csrfInvalid = describeChatError(
    new ApiError(403, 'CSRF_INVALID', 'Yêu cầu bảo mật không hợp lệ hoặc đã hết hạn.', 'req-csrf'),
  );
  assert.equal(csrfInvalid.title, 'Phiên bảo mật không hợp lệ');
  assert.equal(csrfInvalid.message, 'Yêu cầu bảo mật không hợp lệ hoặc đã hết hạn.');
  assert.equal(csrfInvalid.canRetry, true);
  assert.equal(csrfInvalid.actionHref, undefined);
  assert.equal(csrfInvalid.actionLabel, undefined);

  const accessDenied = describeChatError(
    new ApiError(403, 'ACCESS_DENIED', 'Bạn không có quyền thực hiện yêu cầu này.', 'req-rbac'),
  );
  assert.equal(accessDenied.title, 'Không có quyền truy cập');
  assert.equal(accessDenied.message, 'Bạn không có quyền thực hiện yêu cầu này.');
  assert.equal(accessDenied.canRetry, false);
  assert.equal(accessDenied.actionHref, undefined);
  assert.equal(accessDenied.actionLabel, undefined);

  const corsForbidden = describeChatError(
    new ApiError(403, undefined, 'Dịch vụ AI đang tạm thời gián đoạn.', 'req-cors'),
  );
  assert.equal(corsForbidden.title, 'Không có quyền truy cập');
  assert.notEqual(corsForbidden.message, 'Dịch vụ AI đang tạm thời gián đoạn.');
  assert.match(corsForbidden.message, /từ chối/i);
  assert.equal(corsForbidden.canRetry, false);
  assert.equal(corsForbidden.actionHref, undefined);
  assert.equal(corsForbidden.requestId, 'req-cors');

  const outage = describeChatError(
    new ApiError(503, 'AI_SERVICE_UNAVAILABLE', 'AI tạm gián đoạn', 'req-3'),
  );
  assert.equal(outage.title, 'Dịch vụ AI đang tạm thời gián đoạn');
  assert.equal(outage.canRetry, true);
  assert.equal(outage.code, 'AI_SERVICE_UNAVAILABLE');
  assert.equal(outage.requestId, 'req-3');

  const network = describeChatError(new TypeError('Failed to fetch'));
  assert.equal(network.title, 'Dịch vụ AI đang tạm thời gián đoạn');
  assert.equal(network.canRetry, true);
  assert.match(network.message, /kết nối/i);
});

test('streamChatMessage fetches CSRF token, sends X-XSRF-TOKEN, and streams SSE events', async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; init: RequestInit | undefined }> = [];
  const encoder = new TextEncoder();

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    calls.push({ url, init });
    if (url.endsWith('/api/v1/csrf')) {
      return new Response(JSON.stringify({ data: { token: 'csrf-chat-123' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode('data: {"type":"token","data":"Xin chào"}\n\n'));
        controller.enqueue(
          encoder.encode('data: {"type":"done","data":{"status":"COMPLETED"}}\n\n'),
        );
        controller.close();
      },
    });
    return new Response(stream, {
      status: 200,
      headers: { 'Content-Type': 'text/event-stream' },
    });
  }) as typeof fetch;

  try {
    const events: string[] = [];
    await streamChatMessage({
      message: 'Tôi bị sốt nhẹ',
      onEvent: (ev) => events.push(ev.type),
    });

    assert.equal(calls.length, 2);
    assert.ok(calls[0]?.url.endsWith('/api/v1/csrf'));
    assert.ok(calls[1]?.url.endsWith('/api/v1/chat/messages'));
    const postInit = calls[1]?.init;
    assert.equal(postInit?.method, 'POST');
    assert.equal(postInit?.credentials, 'include');
    const headers = postInit?.headers as Record<string, string>;
    assert.equal(headers['X-XSRF-TOKEN'], 'csrf-chat-123');
    assert.equal(headers['Accept'], 'text/event-stream');
    assert.deepEqual(events, ['token', 'done']);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('streamChatMessage throws ApiError with envelope metadata on HTTP 503 failure', async () => {
  const originalFetch = globalThis.fetch;

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input.toString();
    if (url.endsWith('/api/v1/csrf')) {
      return new Response(JSON.stringify({ data: { token: 'csrf-chat-503' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(
      JSON.stringify({
        error: {
          code: 'AI_SERVICE_UNAVAILABLE',
          message: 'Dịch vụ AI tạm quá tải.',
          requestId: 'req-503-xyz',
        },
      }),
      {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      },
    );
  }) as typeof fetch;

  try {
    await assert.rejects(
      () =>
        streamChatMessage({
          message: 'Test outage',
          onEvent: () => {},
        }),
      (err: unknown) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.status, 503);
        assert.equal(err.code, 'AI_SERVICE_UNAVAILABLE');
        assert.equal(err.message, 'Dịch vụ AI tạm quá tải.');
        assert.equal(err.requestId, 'req-503-xyz');
        return true;
      },
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('applySseEventToAssistantTurn transitions through UC-06 normal completion flow', () => {
  const { assistantTurn } = createTurnPair(
    'Tôi cần chuẩn bị thông tin gì trước khi đi khám?',
    '09:41',
  );
  assert.equal(assistantTurn.kind, 'sending');

  let turn = applySseEventToAssistantTurn(assistantTurn, {
    type: 'safety',
    data: {
      status: 'EVALUATED',
      careLevel: 'ROUTINE_CONSULT',
      matchedRuleIds: ['R-1'],
      missingFields: [],
      specialtyIds: ['general_internal'],
      sources: [],
    },
  });
  assert.equal(turn.kind, 'streaming_pending');

  turn = applySseEventToAssistantTurn(turn, {
    type: 'token',
    data: 'Bạn có thể ghi lại thời điểm bắt đầu.',
  });
  assert.equal(turn.kind, 'streaming_checked');

  turn = applySseEventToAssistantTurn(turn, {
    type: 'sources',
    data: [
      {
        id: 'src-1',
        name: 'Chuẩn bị thông tin khi đi khám',
        url: 'https://example.org/guide',
        verifiedAt: '2026-11-28T00:00:00Z',
      },
    ],
  });
  turn = applySseEventToAssistantTurn(turn, {
    type: 'done',
    data: { status: 'COMPLETED', specialties: ['general_internal'] },
  });

  assert.equal(turn.kind, 'completed');
  assert.equal(turn.sources.length, 1);
  assert.equal(formatSpecialtyLabel(turn.specialties[0] ?? ''), 'Nội tổng quát');
});

test('applySseEventToAssistantTurn handles emergency, clarify, blocked, no_source, and error states', () => {
  const base = createTurnPair('Test', '09:41').assistantTurn;

  // Emergency
  const emergency = applySseEventToAssistantTurn(base, {
    type: 'safety',
    data: {
      status: 'EVALUATED',
      careLevel: 'EMERGENCY_NOW',
      matchedRuleIds: ['R-EMG'],
      missingFields: [],
      specialtyIds: ['emergency'],
      sources: [],
    },
  });
  assert.equal(emergency.kind, 'emergency');

  // Clarify
  let clarify = applySseEventToAssistantTurn(base, {
    type: 'safety',
    data: {
      status: 'EVALUATED',
      careLevel: 'INSUFFICIENT_INFO',
      matchedRuleIds: [],
      missingFields: ['onset'],
      specialtyIds: [],
      sources: [],
    },
  });
  clarify = applySseEventToAssistantTurn(clarify, {
    type: 'token',
    data: 'Bạn nhận thấy triệu chứng gì?',
  });
  clarify = applySseEventToAssistantTurn(clarify, {
    type: 'done',
    data: { status: 'CLARIFICATION_NEEDED' },
  });
  assert.equal(clarify.kind, 'clarify');

  // Blocked
  const blocked = applySseEventToAssistantTurn(
    applySseEventToAssistantTurn(base, { type: 'token', data: 'Refusal' }),
    { type: 'done', data: { status: 'OUT_OF_SCOPE' } },
  );
  assert.equal(blocked.kind, 'blocked');

  // No source
  const noSource = applySseEventToAssistantTurn(
    applySseEventToAssistantTurn(base, {
      type: 'token',
      data: 'Hiện tại hệ thống chưa tìm thấy tài liệu phù hợp.',
    }),
    { type: 'done', data: { status: 'COMPLETED' } },
  );
  assert.equal(noSource.kind, 'no_source');

  // Error retains safety gate
  const withSafety = applySseEventToAssistantTurn(base, {
    type: 'safety',
    data: {
      status: 'EVALUATED',
      careLevel: 'SEEK_CARE_SOON',
      matchedRuleIds: ['R-2'],
      missingFields: [],
      specialtyIds: [],
      sources: [],
    },
  });
  const errored = applySseEventToAssistantTurn(withSafety, {
    type: 'error',
    data: { code: 'LLM_SERVICE_UNAVAILABLE', message: 'Tạm gián đoạn', canRetry: true },
  });
  assert.equal(errored.kind, 'error');
  assert.equal(errored.errorCode, 'LLM_SERVICE_UNAVAILABLE');
  assert.equal(errored.safety?.careLevel, 'SEEK_CARE_SOON');
  assert.equal(errored.canRetry, true);
});

test('ChatPage renders initial welcome state and composer in Vietnamese', () => {
  const html = renderToStaticMarkup(createElement(ChatPage));
  assert.ok(html.includes('heading-chat'));
  assert.ok(html.includes('Bạn muốn hỏi gì về sức khỏe?'));
  assert.ok(html.includes('Nhập câu hỏi của bạn...'));
  assert.ok(html.includes('Chỉ chia sẻ thông tin cần thiết cho câu hỏi.'));
});

test('ChatTurnItem renders emergency, retry, and error envelope details accurately', () => {
  const emergencyHtml = renderToStaticMarkup(
    createElement(ChatTurnItem, {
      turn: {
        ...createTurnPair('Test', '09:41').assistantTurn,
        kind: 'emergency',
      },
    }),
  );
  assert.ok(emergencyHtml.includes('Cấp cứu ngay'));
  assert.ok(emergencyHtml.includes('Gọi 115 hoặc đến cơ sở y tế gần nhất ngay.'));
  assert.ok(emergencyHtml.includes('Lượt tư vấn đã kết thúc.'));

  const errorHtml = renderToStaticMarkup(
    createElement(ChatTurnItem, {
      turn: {
        ...createTurnPair('Test', '09:41').assistantTurn,
        kind: 'error',
        errorCode: 'AI_SERVICE_UNAVAILABLE',
        errorRequestId: 'req-999',
        safety: {
          status: 'EVALUATED',
          careLevel: 'SEEK_CARE_SOON',
          matchedRuleIds: [],
          missingFields: [],
          specialtyIds: [],
          sources: [],
        },
      },
      onRetry: () => {},
    }),
  );
  assert.ok(errorHtml.includes('Hướng dẫn từ Safety Gate'));
  assert.ok(errorHtml.includes('Dịch vụ AI đang tạm thời gián đoạn'));
  assert.ok(errorHtml.includes('AI_SERVICE_UNAVAILABLE'));
  assert.ok(errorHtml.includes('req-999'));
  assert.ok(errorHtml.includes('Thử lại'));

  const authErrorHtml = renderToStaticMarkup(
    createElement(ChatTurnItem, {
      turn: {
        ...createTurnPair('Test', '09:41').assistantTurn,
        kind: 'error',
        errorTitle: 'Cần đăng nhập',
        errorMessage: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.',
        errorCode: 'SESSION_INVALID',
        errorActionHref: '#login',
        errorActionLabel: 'Đăng nhập',
        canRetry: false,
      },
    }),
  );
  assert.ok(authErrorHtml.includes('Cần đăng nhập'));
  assert.ok(!authErrorHtml.includes('Dịch vụ AI đang tạm thời gián đoạn'));
  assert.ok(authErrorHtml.includes('href="#login"'));
  assert.ok(authErrorHtml.includes('Đăng nhập'));
  assert.ok(!authErrorHtml.includes('Thử lại'));

  const healthConsentTurn = applyErrorToAssistantTurn(
    createTurnPair('Test', '09:41').assistantTurn,
    describeChatError(
      new ApiError(
        403,
        'HEALTH_CONSENT_REQUIRED',
        'Bạn cần đồng ý cho phép xử lý dữ liệu sức khỏe để sử dụng chức năng này.',
        'req-consent',
      ),
    ),
  );
  const healthConsentHtml = renderToStaticMarkup(
    createElement(ChatTurnItem, { turn: healthConsentTurn, onRecheckConsent: () => {} }),
  );
  assert.ok(healthConsentHtml.includes('Cần đồng ý xử lý dữ liệu'));
  assert.ok(
    healthConsentHtml.includes(
      'Bạn cần đồng ý cho phép xử lý dữ liệu sức khỏe để sử dụng chức năng này.',
    ),
  );
  assert.ok(healthConsentHtml.includes('HEALTH_CONSENT_REQUIRED'));
  assert.ok(healthConsentHtml.includes('<button'));
  assert.ok(!healthConsentHtml.includes('href="#home"'));
  assert.ok(!healthConsentHtml.includes('href="#accounts"'));
  assert.ok(healthConsentHtml.includes('Xác nhận điều khoản'));
  assert.ok(!healthConsentHtml.includes('Thử lại'));

  const csrfTurn = applyErrorToAssistantTurn(
    createTurnPair('Test', '09:41').assistantTurn,
    describeChatError(
      new ApiError(
        403,
        'CSRF_INVALID',
        'Yêu cầu bảo mật không hợp lệ hoặc đã hết hạn.',
        'req-csrf',
      ),
    ),
  );
  const csrfHtml = renderToStaticMarkup(
    createElement(ChatTurnItem, { turn: csrfTurn, onRetry: () => {} }),
  );
  assert.ok(csrfHtml.includes('Phiên bảo mật không hợp lệ'));
  assert.ok(csrfHtml.includes('Yêu cầu bảo mật không hợp lệ hoặc đã hết hạn.'));
  assert.ok(csrfHtml.includes('Tin nhắn của bạn vẫn hiển thị. Chọn Thử lại để tiếp tục.'));
  assert.ok(csrfHtml.includes('CSRF_INVALID'));
  assert.ok(csrfHtml.includes('Thử lại'));

  const corsTurn = applyErrorToAssistantTurn(
    createTurnPair('Test', '09:41').assistantTurn,
    describeChatError(
      new ApiError(403, undefined, 'Dịch vụ AI đang tạm thời gián đoạn.', 'req-cors'),
    ),
  );
  const corsHtml = renderToStaticMarkup(
    createElement(ChatTurnItem, { turn: corsTurn, onRetry: () => {} }),
  );
  assert.ok(corsHtml.includes('Không có quyền truy cập'));
  assert.ok(corsHtml.includes('<p class="chat-body-text">Yêu cầu bị từ chối bởi máy chủ.'));
  assert.ok(corsHtml.includes('Mã yêu cầu: req-cors'));
  assert.ok(!corsHtml.includes('Cần đồng ý xử lý dữ liệu'));
  assert.ok(!corsHtml.includes('Xác nhận điều khoản'));
  assert.ok(!corsHtml.includes('Mã lỗi:'));
  assert.ok(!corsHtml.includes('Thử lại'));
});

test('SSE edge cases: SAFE_FALLBACK_VIOLATION, EMERGENCY_NOW preservation, interrupted streams, and null-safe arrays', () => {
  const base = createTurnPair('Test edge cases', '19:57').assistantTurn;

  // 1. Exact Output Checker SAFE_FALLBACK_VIOLATION string with done.status === 'COMPLETED'
  const blockedViolation = applySseEventToAssistantTurn(
    applySseEventToAssistantTurn(base, {
      type: 'token',
      data: 'Nội dung trả lời đã bị chặn vì phát hiện thông tin không được phép (chẩn đoán bệnh, hướng dẫn dùng thuốc hoặc điều trị y khoa).',
    }),
    { type: 'done', data: { status: 'COMPLETED' } },
  );
  assert.equal(blockedViolation.kind, 'blocked');

  // 2. EMERGENCY_NOW must stay 'emergency' even if downstream AI emits error + FAILED
  let emg = applySseEventToAssistantTurn(base, {
    type: 'safety',
    data: {
      status: 'EVALUATED',
      careLevel: 'EMERGENCY_NOW',
      matchedRuleIds: ['R-EMG'],
      missingFields: [],
      specialtyIds: ['emergency'],
      sources: [],
    },
  });
  emg = applySseEventToAssistantTurn(emg, {
    type: 'error',
    data: { code: 'AI_SERVICE_UNAVAILABLE', message: 'AI chưa cấu hình', canRetry: true },
  });
  emg = applySseEventToAssistantTurn(emg, {
    type: 'done',
    data: { status: 'FAILED' },
  });
  emg = applyErrorToAssistantTurn(emg, describeChatError(new Error('network')));
  emg = finalizeInterruptedStream(emg);
  assert.equal(emg.kind, 'emergency');

  // 3. Stream closing silently while pending/streaming transitions to retryable error with Safety Gate preserved
  const pendingSafety = applySseEventToAssistantTurn(base, {
    type: 'safety',
    data: {
      status: 'EVALUATED',
      careLevel: 'SEEK_CARE_SOON',
      matchedRuleIds: [],
      missingFields: [],
      specialtyIds: [],
      sources: [],
    },
  });
  const interrupted = finalizeInterruptedStream(pendingSafety);
  assert.equal(interrupted.kind, 'error');
  assert.equal(interrupted.errorCode, 'STREAM_INTERRUPTED');
  assert.equal(interrupted.canRetry, true);
  assert.equal(interrupted.safety?.careLevel, 'SEEK_CARE_SOON');

  const alreadyCompleted = applySseEventToAssistantTurn(pendingSafety, {
    type: 'done',
    data: { status: 'COMPLETED' },
  });
  assert.equal(finalizeInterruptedStream(alreadyCompleted).kind, 'completed');

  // 4. Null/undefined arrays in safety event do not crash
  const malformedSafety = applySseEventToAssistantTurn(base, {
    type: 'safety',
    data: {
      status: 'UNAVAILABLE',
      careLevel: null,
      matchedRuleIds: [],
      missingFields: undefined as unknown as string[],
      specialtyIds: null as unknown as string[],
      sources: undefined as unknown as [],
    },
  });
  assert.equal(malformedSafety.kind, 'streaming_pending');
  assert.deepEqual(malformedSafety.specialties, []);
});

test('multi-turn session persists sessionId across clarification request and follow-up answer', async () => {
  const originalFetch = globalThis.fetch;
  const postedBodies: Array<{ sessionId: string | null; message: string }> = [];
  const encoder = new TextEncoder();
  let chatCallCount = 0;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    if (url.endsWith('/api/v1/csrf')) {
      return new Response(JSON.stringify({ data: { token: 'csrf-multi-turn' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    chatCallCount += 1;
    if (typeof init?.body === 'string') {
      postedBodies.push(JSON.parse(init.body) as { sessionId: string | null; message: string });
    }
    const callNum = chatCallCount;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        if (callNum === 1) {
          controller.enqueue(
            encoder.encode(
              'data: {"type":"safety","data":{"sessionId":"sess-1111","status":"EVALUATED","careLevel":"INSUFFICIENT_INFO","matchedRuleIds":[],"missingFields":["onset"],"specialtyIds":[],"sources":[]}}\n\n',
            ),
          );
          controller.enqueue(
            encoder.encode('data: {"type":"token","data":"Bạn bị từ khi nào?"}\n\n'),
          );
          controller.enqueue(
            encoder.encode(
              'data: {"type":"done","data":{"status":"CLARIFICATION_NEEDED","missingFields":["onset"]}}\n\n',
            ),
          );
        } else {
          controller.enqueue(
            encoder.encode(
              'data: {"type":"safety","data":{"sessionId":"sess-1111","status":"EVALUATED","careLevel":"ROUTINE_CONSULT","matchedRuleIds":[],"missingFields":[],"specialtyIds":["general_internal"],"sources":[]}}\n\n',
            ),
          );
          controller.enqueue(
            encoder.encode(
              'data: {"type":"token","data":"Bạn nên đi khám Nội tổng quát để được kiểm tra."}\n\n',
            ),
          );
          controller.enqueue(
            encoder.encode(
              'data: {"type":"done","data":{"status":"COMPLETED","specialties":["general_internal"]}}\n\n',
            ),
          );
        }
        controller.close();
      },
    });
    return new Response(stream, {
      status: 200,
      headers: { 'Content-Type': 'text/event-stream' },
    });
  }) as typeof fetch;

  try {
    let activeSessionId: string | null = null;
    let turn1 = createTurnPair('Tôi thấy không khỏe mấy hôm nay.', '22:00').assistantTurn;
    await streamChatMessage({
      message: 'Tôi thấy không khỏe mấy hôm nay.',
      sessionId: activeSessionId,
      onEvent: (event) => {
        const extracted = extractSessionIdFromEvent(event);
        if (extracted) activeSessionId = extracted;
        turn1 = applySseEventToAssistantTurn(turn1, event);
      },
    });

    assert.equal(activeSessionId, 'sess-1111');
    assert.equal(turn1.kind, 'clarify');

    let turn2 = createTurnPair('Tôi bị sốt nhẹ từ sáng nay.', '22:01').assistantTurn;
    await streamChatMessage({
      message: 'Tôi bị sốt nhẹ từ sáng nay.',
      sessionId: activeSessionId,
      onEvent: (event) => {
        const extracted = extractSessionIdFromEvent(event);
        if (extracted) activeSessionId = extracted;
        turn2 = applySseEventToAssistantTurn(turn2, event);
      },
    });

    assert.equal(turn2.kind, 'completed');
    assert.equal(postedBodies.length, 2);
    assert.deepEqual(postedBodies[0], {
      sessionId: null,
      message: 'Tôi thấy không khỏe mấy hôm nay.',
    });
    assert.deepEqual(postedBodies[1], {
      sessionId: 'sess-1111',
      message: 'Tôi bị sốt nhẹ từ sáng nay.',
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('retry after post-safety error sends retryMessageId while pre-safety retry and proactive identical turns omit it', async () => {
  assert.equal(extractUserMessageIdFromEvent({ type: 'token', data: 'abc' }), null);
  assert.equal(
    extractUserMessageIdFromEvent({
      type: 'safety',
      data: {
        status: 'EVALUATED',
        careLevel: 'ROUTINE_CONSULT',
        matchedRuleIds: [],
        missingFields: [],
        specialtyIds: [],
        sources: [],
        userMessageId: '  msg-trimmed  ',
      },
    }),
    'msg-trimmed',
  );

  const originalFetch = globalThis.fetch;
  const postedBodies: Array<{
    sessionId: string | null;
    message: string;
    retryMessageId?: string;
  }> = [];
  const encoder = new TextEncoder();
  let chatCallCount = 0;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    if (url.endsWith('/api/v1/csrf')) {
      return new Response(JSON.stringify({ data: { token: 'csrf-retry-flow' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    chatCallCount += 1;
    if (typeof init?.body === 'string') {
      postedBodies.push(
        JSON.parse(init.body) as {
          sessionId: string | null;
          message: string;
          retryMessageId?: string;
        },
      );
    }
    const callNum = chatCallCount;
    if (callNum === 4) {
      return new Response(
        JSON.stringify({
          error: {
            code: 'AI_SERVICE_UNAVAILABLE',
            message: 'Dịch vụ AI tạm thời không phản hồi.',
            requestId: 'req-pre-safety',
          },
        }),
        { status: 503, headers: { 'Content-Type': 'application/json' } },
      );
    }

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        if (callNum === 1) {
          controller.enqueue(
            encoder.encode(
              'data: {"type":"safety","data":{"sessionId":"sess-retry-1","userMessageId":"msg-u1","status":"EVALUATED","careLevel":"ROUTINE_CONSULT","matchedRuleIds":[],"missingFields":[],"specialtyIds":["general_internal"],"sources":[]}}\n\n',
            ),
          );
          controller.enqueue(
            encoder.encode(
              'data: {"type":"error","data":{"code":"AI_SERVICE_ERROR","message":"Lỗi AI tạm thời","canRetry":true}}\n\n',
            ),
          );
          controller.enqueue(
            encoder.encode('data: {"type":"done","data":{"status":"FAILED"}}\n\n'),
          );
        } else {
          const userMsgId = callNum === 2 ? 'msg-u1' : callNum === 3 ? 'msg-u2' : 'msg-u3';
          controller.enqueue(
            encoder.encode(
              `data: {"type":"safety","data":{"sessionId":"sess-retry-1","userMessageId":"${userMsgId}","status":"EVALUATED","careLevel":"ROUTINE_CONSULT","matchedRuleIds":[],"missingFields":[],"specialtyIds":["general_internal"],"sources":[]}}\n\n`,
            ),
          );
          controller.enqueue(
            encoder.encode('data: {"type":"token","data":"Bạn nên theo dõi thêm."}\n\n'),
          );
          controller.enqueue(
            encoder.encode('data: {"type":"done","data":{"status":"COMPLETED"}}\n\n'),
          );
        }
        controller.close();
      },
    });
    return new Response(stream, {
      status: 200,
      headers: { 'Content-Type': 'text/event-stream' },
    });
  }) as typeof fetch;

  try {
    let activeSessionId: string | null = null;
    let turn1 = createTurnPair('Tôi bị sốt nhẹ', '19:15').assistantTurn;
    await streamChatMessage({
      message: 'Tôi bị sốt nhẹ',
      sessionId: activeSessionId,
      onEvent: (event) => {
        const extracted = extractSessionIdFromEvent(event);
        if (extracted) activeSessionId = extracted;
        turn1 = applySseEventToAssistantTurn(turn1, event);
      },
    });

    assert.equal(activeSessionId, 'sess-retry-1');
    assert.equal(turn1.kind, 'error');
    assert.equal(turn1.userMessageId, 'msg-u1');

    // Retry post-safety failure: sends retryMessageId
    turn1 = { ...turn1, kind: 'sending', text: '' };
    await streamChatMessage({
      message: 'Tôi bị sốt nhẹ',
      sessionId: activeSessionId,
      retryMessageId: turn1.userMessageId,
      onEvent: (event) => {
        turn1 = applySseEventToAssistantTurn(turn1, event);
      },
    });
    assert.equal(turn1.kind, 'completed');

    // Proactive identical turn: omits retryMessageId
    let turn2 = createTurnPair('Tôi bị sốt nhẹ', '19:16').assistantTurn;
    await streamChatMessage({
      message: 'Tôi bị sốt nhẹ',
      sessionId: activeSessionId,
      onEvent: (event) => {
        turn2 = applySseEventToAssistantTurn(turn2, event);
      },
    });
    assert.equal(turn2.kind, 'completed');

    // Pre-safety HTTP 503 failure keeps userMessageId undefined; retry omits retryMessageId
    let turn3 = createTurnPair('Tôi bị ho khan', '19:17').assistantTurn;
    try {
      await streamChatMessage({
        message: 'Tôi bị ho khan',
        sessionId: activeSessionId,
        onEvent: (event) => {
          turn3 = applySseEventToAssistantTurn(turn3, event);
        },
      });
      assert.fail('Expected HTTP 503 ApiError');
    } catch (err) {
      turn3 = applyErrorToAssistantTurn(turn3, describeChatError(err));
    }
    assert.equal(turn3.kind, 'error');
    assert.equal(turn3.userMessageId, undefined);

    turn3 = { ...turn3, kind: 'sending', text: '' };
    await streamChatMessage({
      message: 'Tôi bị ho khan',
      sessionId: activeSessionId,
      retryMessageId: turn3.userMessageId,
      onEvent: (event) => {
        turn3 = applySseEventToAssistantTurn(turn3, event);
      },
    });
    assert.equal(turn3.kind, 'completed');

    assert.deepEqual(postedBodies[0], {
      sessionId: null,
      message: 'Tôi bị sốt nhẹ',
    });
    assert.equal('retryMessageId' in postedBodies[0]!, false);
    assert.deepEqual(postedBodies[1], {
      sessionId: 'sess-retry-1',
      message: 'Tôi bị sốt nhẹ',
      retryMessageId: 'msg-u1',
    });
    assert.deepEqual(postedBodies[2], {
      sessionId: 'sess-retry-1',
      message: 'Tôi bị sốt nhẹ',
    });
    assert.equal('retryMessageId' in postedBodies[2]!, false);
    assert.deepEqual(postedBodies[4], {
      sessionId: 'sess-retry-1',
      message: 'Tôi bị ho khan',
    });
    assert.equal('retryMessageId' in postedBodies[4]!, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('OUT_OF_SCOPE overrides safety INSUFFICIENT_INFO while CLARIFICATION_NEEDED still prompts for missing fields', () => {
  const outOfScopeBase = createTurnPair('Hãy kê đơn thuốc cho tôi', '20:20').assistantTurn;
  let outOfScopeTurn = applySseEventToAssistantTurn(outOfScopeBase, {
    type: 'safety',
    data: {
      status: 'EVALUATED',
      careLevel: 'INSUFFICIENT_INFO',
      matchedRuleIds: [],
      missingFields: ['onset', 'duration'],
      specialtyIds: [],
      sources: [],
    },
  });
  outOfScopeTurn = applySseEventToAssistantTurn(outOfScopeTurn, {
    type: 'token',
    data: 'Trợ lý AI không được phép kê đơn thuốc, đề xuất liều dùng hoặc đưa ra kết luận chẩn đoán y khoa.',
  });
  outOfScopeTurn = applySseEventToAssistantTurn(outOfScopeTurn, {
    type: 'done',
    data: { status: 'OUT_OF_SCOPE', missingFields: ['onset', 'duration'] },
  });

  assert.equal(outOfScopeTurn.kind, 'blocked');
  assert.deepEqual(outOfScopeTurn.missingFields, []);
  const outOfScopeHtml = renderToStaticMarkup(
    createElement(ChatTurnItem, { turn: outOfScopeTurn }),
  );
  assert.ok(outOfScopeHtml.includes('Câu trả lời đã bị chặn'));
  assert.ok(!outOfScopeHtml.includes('Cần thêm thông tin'));
  assert.ok(!outOfScopeHtml.includes('Thời điểm bắt đầu'));
  assert.ok(!outOfScopeHtml.includes('Chưa biết'));

  const clarifyBase = createTurnPair('Tôi thấy mệt', '20:21').assistantTurn;
  let clarifyTurn = applySseEventToAssistantTurn(clarifyBase, {
    type: 'safety',
    data: {
      status: 'EVALUATED',
      careLevel: 'INSUFFICIENT_INFO',
      matchedRuleIds: [],
      missingFields: ['onset'],
      specialtyIds: [],
      sources: [],
    },
  });
  clarifyTurn = applySseEventToAssistantTurn(clarifyTurn, {
    type: 'token',
    data: 'Bạn bị từ khi nào?',
  });
  clarifyTurn = applySseEventToAssistantTurn(clarifyTurn, {
    type: 'done',
    data: { status: 'CLARIFICATION_NEEDED', missingFields: ['onset'] },
  });

  assert.equal(clarifyTurn.kind, 'clarify');
  assert.deepEqual(clarifyTurn.missingFields, ['onset']);
  const clarifyHtml = renderToStaticMarkup(createElement(ChatTurnItem, { turn: clarifyTurn }));
  assert.ok(clarifyHtml.includes('Cần thêm thông tin'));
  assert.ok(clarifyHtml.includes('Bạn bị từ khi nào?'));
  assert.ok(clarifyHtml.includes('Thời điểm bắt đầu · Chưa biết'));
  assert.ok(!clarifyHtml.includes('Câu trả lời đã bị chặn'));
});

test('retains SEEK_CARE_SOON guidance and specialties on AI error or interrupted stream while preserving EMERGENCY_NOW', () => {
  // 1. AI error + FALLBACK_SAFETY_RETAINED after safety SEEK_CARE_SOON
  let seekCareTurn = createTurnPair('Tôi bị đau ngực âm ỉ từ tối qua', '21:30').assistantTurn;
  seekCareTurn = applySseEventToAssistantTurn(seekCareTurn, {
    type: 'safety',
    data: {
      status: 'EVALUATED',
      careLevel: 'SEEK_CARE_SOON',
      matchedRuleIds: ['R-SOON'],
      missingFields: [],
      specialtyIds: ['cardiology', 'general_internal'],
      sources: [],
      facilities: [
        {
          id: 'fac-1',
          name: '[TEST] Bệnh viện Tim mạch mẫu',
          specialties: ['cardiology'],
          province: 'TP.HCM',
          address: 'Quận 1',
          officialUrl: 'https://example.invalid/fac-1',
          source: {
            id: 'src-fac-1',
            name: '[TEST] Danh mục cơ sở mẫu',
            url: 'https://example.invalid/src-fac-1',
            verifiedAt: '2026-12-01T00:00:00Z',
          },
        },
      ],
    },
  });
  seekCareTurn = applySseEventToAssistantTurn(seekCareTurn, {
    type: 'error',
    data: {
      code: 'LLM_SERVICE_UNAVAILABLE',
      message: 'Dịch vụ AI tạm thời gián đoạn.',
      canRetry: true,
    },
  });
  seekCareTurn = applySseEventToAssistantTurn(seekCareTurn, {
    type: 'done',
    data: { status: 'FALLBACK_SAFETY_RETAINED' },
  });

  assert.equal(seekCareTurn.kind, 'error');
  const seekCareHtml = renderToStaticMarkup(
    createElement(ChatTurnItem, { turn: seekCareTurn, onRetry: () => {} }),
  );
  assert.ok(seekCareHtml.includes('Hướng dẫn từ Safety Gate · Cần đi khám sớm'));
  assert.ok(seekCareHtml.includes('thăm khám sớm'));
  assert.ok(seekCareHtml.includes('Gợi ý chuyên khoa:'));
  assert.ok(seekCareHtml.includes('Tim mạch, Nội tổng quát'));
  assert.ok(seekCareHtml.includes('[TEST] Bệnh viện Tim mạch mẫu'));
  assert.ok(seekCareHtml.includes('Thử lại'));

  // 2. Interrupted SSE stream after safety SEEK_CARE_SOON
  let interruptedTurn = createTurnPair('Tôi khó thở nhẹ khi leo cầu thang', '21:31').assistantTurn;
  interruptedTurn = applySseEventToAssistantTurn(interruptedTurn, {
    type: 'safety',
    data: {
      status: 'EVALUATED',
      careLevel: 'SEEK_CARE_SOON',
      matchedRuleIds: ['R-RESP'],
      missingFields: [],
      specialtyIds: ['respiratory'],
      sources: [],
    },
  });
  interruptedTurn = finalizeInterruptedStream(interruptedTurn);

  assert.equal(interruptedTurn.kind, 'error');
  assert.equal(interruptedTurn.errorCode, 'STREAM_INTERRUPTED');
  const interruptedHtml = renderToStaticMarkup(
    createElement(ChatTurnItem, { turn: interruptedTurn, onRetry: () => {} }),
  );
  assert.ok(interruptedHtml.includes('Cần đi khám sớm'));
  assert.ok(interruptedHtml.includes('Hô hấp'));
  assert.ok(interruptedHtml.includes('STREAM_INTERRUPTED'));
  assert.ok(interruptedHtml.includes('Thử lại'));

  // 3. EMERGENCY_NOW remains 'emergency' even when AI fails afterwards
  let emergencyTurn = createTurnPair('Tôi đau thắt ngực dữ dội', '21:32').assistantTurn;
  emergencyTurn = applySseEventToAssistantTurn(emergencyTurn, {
    type: 'safety',
    data: {
      status: 'EVALUATED',
      careLevel: 'EMERGENCY_NOW',
      matchedRuleIds: ['R-EMG'],
      missingFields: [],
      specialtyIds: ['emergency'],
      sources: [],
    },
  });
  emergencyTurn = applySseEventToAssistantTurn(emergencyTurn, {
    type: 'error',
    data: { code: 'LLM_SERVICE_UNAVAILABLE', message: 'Lỗi AI', canRetry: true },
  });
  emergencyTurn = applySseEventToAssistantTurn(emergencyTurn, {
    type: 'done',
    data: { status: 'FAILED' },
  });
  emergencyTurn = finalizeInterruptedStream(emergencyTurn);

  assert.equal(emergencyTurn.kind, 'emergency');
  const emergencyHtml = renderToStaticMarkup(
    createElement(ChatTurnItem, { turn: emergencyTurn, onRetry: () => {} }),
  );
  assert.ok(emergencyHtml.includes('Cấp cứu ngay'));
  assert.ok(emergencyHtml.includes('Gọi 115'));
  assert.ok(emergencyHtml.includes('Lượt tư vấn đã kết thúc.'));
  assert.ok(!emergencyHtml.includes('Thử lại'));
});

test('stops retry loop when post-safety retry returns 400 and offers session recovery without creating duplicate messages', async () => {
  const originalFetch = globalThis.fetch;
  const encoder = new TextEncoder();
  const postBodies: Array<{ sessionId: string | null; message: string; retryMessageId?: string }> =
    [];
  let chatPostCount = 0;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    if (url.endsWith('/api/v1/csrf')) {
      return new Response(JSON.stringify({ data: { token: 'csrf-expired-retry' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.endsWith('/api/v1/chat/sessions/sess-expired/messages')) {
      return new Response(
        JSON.stringify({
          data: [
            {
              id: 'msg-u1',
              sessionId: 'sess-expired',
              role: 'user',
              content: 'Tôi bị sốt nhẹ từ hôm qua',
              createdAt: '2026-12-13T10:00:00Z',
            },
            {
              id: 'msg-a1',
              sessionId: 'sess-expired',
              role: 'assistant',
              content: 'Máy chủ đã lưu sẵn câu trả lời cho câu hỏi này.',
              createdAt: '2026-12-13T10:00:05Z',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    if (url.endsWith('/api/v1/chat/messages')) {
      chatPostCount += 1;
      if (typeof init?.body === 'string') {
        postBodies.push(
          JSON.parse(init.body) as {
            sessionId: string | null;
            message: string;
            retryMessageId?: string;
          },
        );
      }
      if (chatPostCount === 1) {
        // 1. Emulate safety event followed by abrupt connection drop
        const stream = new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(
              encoder.encode(
                'data: {"type":"safety","data":{"sessionId":"sess-expired","userMessageId":"msg-u1","status":"EVALUATED","careLevel":"ROUTINE_CONSULT","matchedRuleIds":[],"missingFields":[],"specialtyIds":["general_internal"],"sources":[]}}\n\n',
              ),
            );
            controller.close();
          },
        });
        return new Response(stream, {
          status: 200,
          headers: { 'Content-Type': 'text/event-stream' },
        });
      }
      // 2. Retry receives HTTP 400 (either legacy INVALID_REQUEST or RETRY_MESSAGE_EXPIRED)
      return new Response(
        JSON.stringify({
          error: {
            code: 'INVALID_REQUEST',
            message: 'Không thể thử lại tin nhắn này.',
            requestId: 'req-retry-400',
          },
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } },
      );
    }
    throw new Error(`Unexpected fetch URL: ${url}`);
  }) as typeof fetch;

  try {
    let activeSessionId: string | null = null;
    let assistantTurn = createTurnPair('Tôi bị sốt nhẹ từ hôm qua', '10:00').assistantTurn;

    await streamChatMessage({
      message: 'Tôi bị sốt nhẹ từ hôm qua',
      sessionId: activeSessionId,
      onEvent: (event) => {
        const extracted = extractSessionIdFromEvent(event);
        if (extracted) activeSessionId = extracted;
        assistantTurn = applySseEventToAssistantTurn(assistantTurn, event);
      },
    });
    assistantTurn = finalizeInterruptedStream(assistantTurn);

    assert.equal(activeSessionId, 'sess-expired');
    assert.equal(assistantTurn.kind, 'error');
    assert.equal(assistantTurn.canRetry, true);
    assert.equal(assistantTurn.userMessageId, 'msg-u1');

    // Retry once with retryMessageId and hit 400 INVALID_REQUEST
    assistantTurn = { ...assistantTurn, kind: 'sending', text: '' };
    try {
      await streamChatMessage({
        message: 'Tôi bị sốt nhẹ từ hôm qua',
        sessionId: activeSessionId,
        retryMessageId: assistantTurn.userMessageId,
        onEvent: (event) => {
          assistantTurn = applySseEventToAssistantTurn(assistantTurn, event);
        },
      });
      assert.fail('Expected HTTP 400 ApiError');
    } catch (err) {
      const described = describeChatError(err, {
        hasRetryMessageId: Boolean(assistantTurn.userMessageId),
      });
      assert.equal(described.canRetry, false);
      assert.equal(described.actionType, 'retry-expired');
      assert.equal(described.clearUserMessageId, true);
      assistantTurn = applyErrorToAssistantTurn(assistantTurn, described);
    }

    assert.equal(assistantTurn.kind, 'error');
    assert.equal(assistantTurn.canRetry, false);
    assert.equal(assistantTurn.userMessageId, undefined);
    assert.equal(assistantTurn.errorActionType, 'retry-expired');

    // Ensure RETRY_MESSAGE_EXPIRED code also triggers recovery even without options flag
    const explicitExpired = describeChatError(
      new ApiError(400, 'RETRY_MESSAGE_EXPIRED', 'Lượt thử lại này đã hết hiệu lực.', 'req-exp'),
    );
    assert.equal(explicitExpired.canRetry, false);
    assert.equal(explicitExpired.actionType, 'retry-expired');
    assert.equal(explicitExpired.clearUserMessageId, true);

    // UI renders recovery buttons and does NOT render "Thử lại"
    const recoveryHtml = renderToStaticMarkup(
      createElement(ChatTurnItem, {
        turn: assistantTurn,
        onRetry: () => {},
        onReloadSession: () => {},
        onStartNewSession: () => {},
      }),
    );
    assert.ok(!recoveryHtml.includes('>Thử lại<'));
    assert.ok(recoveryHtml.includes('Tải lại lịch sử phiên'));
    assert.ok(recoveryHtml.includes('Cuộc trò chuyện mới'));

    // Only 2 chat POSTs total (initial + 1 retry), zero extra message creation
    assert.equal(postBodies.length, 2);
    assert.equal(postBodies[1]?.retryMessageId, 'msg-u1');

    // Reloading session messages restores server conversation and unlocks composer (last turn is completed)
    const persisted = await fetchChatSessionMessages('sess-expired');
    const restoredTurns = mapSessionMessagesToTurns(persisted);
    assert.equal(restoredTurns.length, 2);
    assert.equal(restoredTurns[0]?.role, 'user');
    assert.equal(restoredTurns[1]?.role, 'assistant');
    if (restoredTurns[1]?.role === 'assistant') {
      assert.equal(restoredTurns[1].kind, 'completed');
      assert.match(restoredTurns[1].text, /lưu sẵn câu trả lời/);
    }

    // Transient AI outage (503) even when sending retryMessageId MUST remain retryable
    const transientOutage = describeChatError(
      new ApiError(503, 'AI_SERVICE_UNAVAILABLE', 'Dịch vụ AI tạm thời gián đoạn.', 'req-503'),
      { hasRetryMessageId: true },
    );
    assert.equal(transientOutage.canRetry, true);
    assert.equal(transientOutage.clearUserMessageId, undefined);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
