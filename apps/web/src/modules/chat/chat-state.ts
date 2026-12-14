import { ApiError } from '../../lib/api';
import type {
  AssistantTurnKind,
  ChatAssistantTurn,
  ChatErrorActionType,
  ChatFeedbackDraft,
  ChatFeedbackErrorView,
  ChatFeedbackInput,
  ChatSafetyPayload,
  ChatSessionMessage,
  ChatSseEvent,
  ChatTurn,
  ChatUnhelpfulReason,
  ChatUserTurn,
} from './chat-types';

const SPECIALTY_LABELS: Record<string, string> = {
  general_internal: 'Nội tổng quát',
  internal_medicine: 'Nội tổng quát',
  emergency: 'Cấp cứu',
  cardiology: 'Tim mạch',
  respiratory: 'Hô hấp',
  pulmonology: 'Hô hấp',
  gastroenterology: 'Tiêu hóa',
  neurology: 'Thần kinh',
  pediatrics: 'Nhi khoa',
  dermatology: 'Da liễu',
  ent: 'Tai Mũi Họng',
};

const FIELD_LABELS: Record<string, string> = {
  onset: 'Thời điểm bắt đầu',
  onset_time: 'Thời điểm bắt đầu',
  duration: 'Thời gian kéo dài',
  severity: 'Mức độ nặng',
  age: 'Độ tuổi',
  age_group: 'Nhóm tuổi',
  associated_symptoms: 'Triệu chứng kèm theo',
  pregnancy: 'Tình trạng thai kỳ',
  chronic_conditions: 'Bệnh nền',
};

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/** Formats time strictly in 24-hour HH:mm format (NFR-22). */
export function formatTime24h(date = new Date()): string {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

/** Formats an ISO date string strictly as dd/mm/yyyy (NFR-22). Returns null for invalid dates. */
export function formatDateDdMmYyyy(isoDate: string | undefined): string | null {
  if (!isoDate) return null;
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return null;
  return `${pad2(parsed.getDate())}/${pad2(parsed.getMonth() + 1)}/${parsed.getFullYear()}`;
}

export const ACCOUNT_SESSION_REFRESH_EVENT = 'health-account-session-refresh';

/** Requests App to re-check the active session so ConsentGate opens in place on #chat. */
export function requestAccountSessionRefresh(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(ACCOUNT_SESSION_REFRESH_EVENT));
  }
}

export interface DescribedChatError {
  title: string;
  message: string;
  code?: string | undefined;
  requestId?: string | undefined;
  actionHref?: string | undefined;
  actionLabel?: string | undefined;
  actionType?: ChatErrorActionType | undefined;
  clearUserMessageId?: boolean | undefined;
  canRetry: boolean;
}

const GENERIC_API_FALLBACK_MESSAGE = 'Dịch vụ AI đang tạm thời gián đoạn.';

function specificApiMessage(error: ApiError, fallback: string): string {
  const trimmed = error.message.trim();
  if (!trimmed || (!error.code && trimmed === GENERIC_API_FALLBACK_MESSAGE)) {
    return fallback;
  }
  return trimmed;
}

export function describeChatError(
  error: unknown,
  options?: { hasRetryMessageId?: boolean },
): DescribedChatError {
  if (error instanceof ApiError) {
    if (error.status === 401 || error.code === 'UNAUTHORIZED' || error.code === 'SESSION_INVALID') {
      return {
        title: 'Cần đăng nhập',
        message: specificApiMessage(error, 'Bạn cần đăng nhập để trò chuyện với trợ lý AI.'),
        code: error.code,
        requestId: error.requestId,
        actionHref: '#login',
        actionLabel: 'Đăng nhập',
        canRetry: false,
      };
    }
    if (error.code === 'HEALTH_CONSENT_REQUIRED' || error.code === 'CONSENT_REQUIRED') {
      return {
        title: 'Cần đồng ý xử lý dữ liệu',
        message: specificApiMessage(
          error,
          'Bạn cần đồng ý cho phép xử lý dữ liệu sức khỏe trước khi sử dụng tính năng trò chuyện.',
        ),
        code: error.code,
        requestId: error.requestId,
        actionType: 'recheck-consent',
        actionLabel: 'Xác nhận điều khoản',
        canRetry: false,
      };
    }
    if (error.code === 'CSRF_INVALID') {
      return {
        title: 'Phiên bảo mật không hợp lệ',
        message: specificApiMessage(error, 'Yêu cầu bảo mật không hợp lệ hoặc đã hết hạn.'),
        code: error.code,
        requestId: error.requestId,
        canRetry: true,
      };
    }
    if (error.status === 403 || error.code === 'ACCESS_DENIED' || error.code === 'FORBIDDEN') {
      return {
        title: 'Không có quyền truy cập',
        message: specificApiMessage(
          error,
          'Yêu cầu bị từ chối bởi máy chủ. Vui lòng kiểm tra quyền tài khoản hoặc địa chỉ truy cập.',
        ),
        code: error.code,
        requestId: error.requestId,
        canRetry: false,
      };
    }
    if (
      error.code === 'RETRY_MESSAGE_EXPIRED' ||
      (error.status === 400 && options?.hasRetryMessageId === true)
    ) {
      return {
        title: 'Lượt thử lại đã hết hiệu lực',
        message: specificApiMessage(
          error,
          'Phản hồi trước đó có thể đã được lưu trên máy chủ hoặc lượt thử lại không còn hợp lệ. Vui lòng tải lại lịch sử phiên hoặc bắt đầu cuộc trò chuyện mới.',
        ),
        code: error.code,
        requestId: error.requestId,
        actionType: 'retry-expired',
        canRetry: false,
        clearUserMessageId: true,
      };
    }
    return {
      title: 'Dịch vụ AI đang tạm thời gián đoạn',
      message: error.message || GENERIC_API_FALLBACK_MESSAGE,
      code: error.code,
      requestId: error.requestId,
      canRetry: true,
    };
  }

  return {
    title: 'Dịch vụ AI đang tạm thời gián đoạn',
    message: 'Không thể kết nối đến dịch vụ AI. Vui lòng kiểm tra kết nối và thử lại.',
    canRetry: true,
  };
}

export function formatSpecialtyLabel(id: string): string {
  const key = id.trim().toLowerCase();
  if (SPECIALTY_LABELS[key]) {
    return SPECIALTY_LABELS[key];
  }
  return id.replace(/[_-]+/g, ' ').trim();
}

export function formatMissingFieldLabel(field: string): string {
  const key = field.trim().toLowerCase();
  return FIELD_LABELS[key] ?? field.replace(/[_-]+/g, ' ').trim();
}

export function describeSafetyFallbackGuidance(safety: ChatSafetyPayload): {
  label: string | null;
  guidance: string;
} {
  if (safety.status !== 'EVALUATED' || !safety.careLevel) {
    return {
      label: null,
      guidance:
        'Chưa đánh giá được mức độ rủi ro lâm sàng. Bạn có thể xem cơ sở y tế trong danh mục để tìm hỗ trợ phù hợp.',
    };
  }
  switch (safety.careLevel) {
    case 'EMERGENCY_NOW':
      return {
        label: 'Cấp cứu ngay',
        guidance: 'Gọi 115 hoặc đến cơ sở y tế gần nhất ngay.',
      };
    case 'SEEK_CARE_SOON':
      return {
        label: 'Cần đi khám sớm',
        guidance: 'Bạn nên liên hệ hoặc đến cơ sở y tế để được thăm khám sớm.',
      };
    case 'ROUTINE_CONSULT':
      return {
        label: 'Nên khám định kỳ',
        guidance:
          'Bạn nên sắp xếp lịch khám để được bác sĩ kiểm tra khi triệu chứng kéo dài hoặc tái phát.',
      };
    case 'GENERAL_SELF_CARE_INFO':
      return {
        label: 'Thông tin tự chăm sóc',
        guidance: 'Theo dõi tình trạng sức khỏe và đi khám nếu xuất hiện dấu hiệu bất thường.',
      };
    case 'INSUFFICIENT_INFO':
      return {
        label: 'Cần thêm thông tin',
        guidance:
          'Chưa đủ thông tin để đánh giá đầy đủ mức độ rủi ro. Bạn có thể cung cấp thêm triệu chứng hoặc xem cơ sở y tế phù hợp.',
      };
  }
}

export function createTurnPair(
  message: string,
  timestamp = formatTime24h(),
): { userTurn: ChatUserTurn; assistantTurn: ChatAssistantTurn } {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  return {
    userTurn: {
      id: `user-${suffix}`,
      role: 'user',
      text: message,
      timestamp,
    },
    assistantTurn: {
      id: `assistant-${suffix}`,
      role: 'assistant',
      kind: 'sending',
      timestamp,
      text: '',
      sources: [],
      specialties: [],
      missingFields: [],
    },
  };
}

function isEmergencyTurn(turn: ChatAssistantTurn): boolean {
  return (
    turn.kind === 'emergency' ||
    (turn.safety?.status === 'EVALUATED' && turn.safety.careLevel === 'EMERGENCY_NOW')
  );
}

function classifyCompletedKind(turn: ChatAssistantTurn, doneStatus?: string): AssistantTurnKind {
  if (doneStatus === 'EMERGENCY_HANDLED' || turn.safety?.careLevel === 'EMERGENCY_NOW') {
    return 'emergency';
  }
  if (doneStatus === 'OUT_OF_SCOPE') {
    return 'blocked';
  }
  if (doneStatus === 'CLARIFICATION_NEEDED') {
    return 'clarify';
  }
  const lowerText = turn.text.toLowerCase();
  if (
    lowerText.includes('nội dung trả lời đã bị chặn') ||
    lowerText.includes('chưa đáp ứng yêu cầu an toàn') ||
    lowerText.includes('không được phép kê đơn') ||
    lowerText.includes('nội dung phản hồi không đạt kiểm tra an toàn')
  ) {
    return 'blocked';
  }
  if (turn.safety?.careLevel === 'INSUFFICIENT_INFO') {
    return 'clarify';
  }
  if (
    turn.sources.length === 0 &&
    (lowerText.includes('chưa tìm thấy tài liệu') ||
      lowerText.includes('không tìm thấy tài liệu y khoa chính thức'))
  ) {
    return 'no_source';
  }
  return 'completed';
}

export function applyErrorToAssistantTurn(
  turn: ChatAssistantTurn,
  described: DescribedChatError,
): ChatAssistantTurn {
  if (isEmergencyTurn(turn)) {
    return turn;
  }
  return {
    ...turn,
    kind: 'error',
    userMessageId: described.clearUserMessageId ? undefined : turn.userMessageId,
    errorTitle: described.title,
    errorMessage: described.message,
    errorCode: described.code,
    errorRequestId: described.requestId,
    errorActionHref: described.actionHref,
    errorActionLabel: described.actionLabel,
    errorActionType: described.actionType,
    canRetry: described.canRetry,
  };
}

/** Converts persisted backend session messages into UI turns when recovering an interrupted session. */
export function mapSessionMessagesToTurns(messages: ChatSessionMessage[]): ChatTurn[] {
  return messages.map((msg) => {
    const parsed = msg.createdAt ? new Date(msg.createdAt) : new Date();
    const timestamp = Number.isNaN(parsed.getTime()) ? formatTime24h() : formatTime24h(parsed);
    if (msg.role === 'user') {
      return {
        id: msg.id,
        role: 'user',
        text: msg.content,
        timestamp,
      };
    }
    return {
      id: msg.id,
      role: 'assistant',
      kind: 'completed',
      timestamp,
      text: msg.content,
      assistantMessageId: msg.id,
      sources: [],
      specialties: [],
      missingFields: [],
    };
  });
}

export function finalizeInterruptedStream(turn: ChatAssistantTurn): ChatAssistantTurn {
  if (isEmergencyTurn(turn)) {
    return turn;
  }
  if (
    turn.kind === 'sending' ||
    turn.kind === 'streaming_pending' ||
    turn.kind === 'streaming_checked'
  ) {
    return {
      ...turn,
      kind: 'error',
      errorTitle: 'Dịch vụ AI đang tạm thời gián đoạn',
      errorMessage: 'Kết nối tới trợ lý AI bị gián đoạn trước khi hoàn tất câu trả lời.',
      errorCode: 'STREAM_INTERRUPTED',
      canRetry: true,
    };
  }
  return turn;
}

function extractSafetyStringField(
  event: ChatSseEvent,
  field: 'sessionId' | 'userMessageId',
): string | null {
  if (event.type !== 'safety') {
    return null;
  }
  const raw = event.data?.[field];
  if (typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** Extracts the server-assigned chat session ID from the initial `safety` SSE event. */
export function extractSessionIdFromEvent(event: ChatSseEvent): string | null {
  return extractSafetyStringField(event, 'sessionId');
}

/** Extracts the persisted user message ID from the initial `safety` SSE event for deduplicated retries. */
export function extractUserMessageIdFromEvent(event: ChatSseEvent): string | null {
  return extractSafetyStringField(event, 'userMessageId');
}

export function applySseEventToAssistantTurn(
  turn: ChatAssistantTurn,
  event: ChatSseEvent,
): ChatAssistantTurn {
  switch (event.type) {
    case 'safety': {
      const specialtyIds = Array.isArray(event.data.specialtyIds) ? event.data.specialtyIds : [];
      const missingFields = Array.isArray(event.data.missingFields) ? event.data.missingFields : [];
      const sources = Array.isArray(event.data.sources) ? event.data.sources : [];
      const incomingUserMessageId = extractUserMessageIdFromEvent(event);
      const nextKind: AssistantTurnKind =
        event.data.status === 'EVALUATED' && event.data.careLevel === 'EMERGENCY_NOW'
          ? 'emergency'
          : turn.kind === 'sending'
            ? 'streaming_pending'
            : turn.kind;
      return {
        ...turn,
        kind: nextKind,
        userMessageId: incomingUserMessageId ?? turn.userMessageId,
        safety: {
          ...event.data,
          specialtyIds,
          missingFields,
          sources,
        },
        specialties: specialtyIds.length > 0 ? specialtyIds : turn.specialties,
        missingFields: missingFields.length > 0 ? missingFields : turn.missingFields,
        sources: sources.length > 0 ? sources : turn.sources,
      };
    }
    case 'token': {
      const nextText = turn.text + event.data;
      const nextKind: AssistantTurnKind = isEmergencyTurn(turn) ? 'emergency' : 'streaming_checked';
      return {
        ...turn,
        kind: nextKind,
        text: nextText,
      };
    }
    case 'sources': {
      const nextSources = Array.isArray(event.data) ? event.data : turn.sources;
      return {
        ...turn,
        sources: nextSources,
      };
    }
    case 'error': {
      if (isEmergencyTurn(turn)) {
        return turn;
      }
      return {
        ...turn,
        kind: 'error',
        errorTitle: 'Dịch vụ AI đang tạm thời gián đoạn',
        errorMessage: event.data.message || 'Dịch vụ AI đang tạm thời gián đoạn.',
        errorCode: event.data.code,
        canRetry: event.data.canRetry ?? true,
      };
    }
    case 'done': {
      if (isEmergencyTurn(turn)) {
        return {
          ...turn,
          kind: 'emergency',
          timestamp: formatTime24h(),
        };
      }
      if (turn.kind === 'error' || event.data.status === 'FALLBACK_SAFETY_RETAINED') {
        const doneSpecialties = Array.isArray(event.data.specialties) ? event.data.specialties : [];
        return {
          ...turn,
          kind: 'error',
          specialties: doneSpecialties.length > 0 ? doneSpecialties : turn.specialties,
          errorTitle: turn.errorTitle || 'Dịch vụ AI đang tạm thời gián đoạn',
          canRetry: turn.canRetry ?? true,
        };
      }
      if (event.data.status === 'FAILED') {
        return {
          ...turn,
          kind: 'error',
          errorTitle: turn.errorTitle || 'Dịch vụ AI đang tạm thời gián đoạn',
          errorMessage: turn.errorMessage || 'Dịch vụ AI đang tạm thời gián đoạn.',
          canRetry: true,
        };
      }
      const doneSpecialties = Array.isArray(event.data.specialties) ? event.data.specialties : [];
      const doneMissingFields = Array.isArray(event.data.missingFields)
        ? event.data.missingFields
        : [];
      const doneAssistantMessageId =
        typeof event.data.assistantMessageId === 'string' &&
        event.data.assistantMessageId.trim().length > 0
          ? event.data.assistantMessageId.trim()
          : undefined;
      const merged: ChatAssistantTurn = {
        ...turn,
        assistantMessageId: doneAssistantMessageId ?? turn.assistantMessageId,
        specialties: doneSpecialties.length > 0 ? doneSpecialties : turn.specialties,
        missingFields: doneMissingFields.length > 0 ? doneMissingFields : turn.missingFields,
        timestamp: formatTime24h(),
      };
      const kind = classifyCompletedKind(merged, event.data.status);
      return {
        ...merged,
        kind,
        missingFields: kind === 'blocked' ? [] : merged.missingFields,
      };
    }
  }
}

export function updateAssistantTurnInList(
  turns: ChatTurn[],
  assistantId: string,
  updater: (turn: ChatAssistantTurn) => ChatAssistantTurn,
): ChatTurn[] {
  return turns.map((turn) =>
    turn.id === assistantId && turn.role === 'assistant' ? updater(turn) : turn,
  );
}

// --- UC-08 Feedback helpers ---

export const MAX_FEEDBACK_NOTE_LENGTH = 3000;
export const HELPFUL_FEEDBACK_REASON = 'HELPFUL' as const;

export const FEEDBACK_REASON_OPTIONS: ReadonlyArray<{
  value: ChatUnhelpfulReason;
  label: string;
}> = [
  { value: 'INCORRECT', label: 'Thông tin sai' },
  { value: 'IRRELEVANT_SOURCE', label: 'Nguồn không liên quan' },
  { value: 'UNCLEAR', label: 'Khó hiểu' },
  { value: 'OTHER', label: 'Khác' },
];

export const EMPTY_FEEDBACK_DRAFT: ChatFeedbackDraft = {
  reason: null,
  note: '',
  shareConversation: false,
};

const GENERIC_SEND_FALLBACK_MESSAGE = 'Không thể gửi yêu cầu. Vui lòng thử lại.';

function specificFeedbackMessage(error: ApiError, fallback: string): string {
  const trimmed = error.message.trim();
  if (
    !trimmed ||
    (!error.code &&
      (trimmed === GENERIC_API_FALLBACK_MESSAGE || trimmed === GENERIC_SEND_FALLBACK_MESSAGE))
  ) {
    return fallback;
  }
  return trimmed;
}

export function buildHelpfulFeedbackInput(): ChatFeedbackInput {
  return {
    reason: HELPFUL_FEEDBACK_REASON,
    note: '',
    shareConversation: false,
  };
}

export function buildUnhelpfulFeedbackInput(draft: ChatFeedbackDraft): ChatFeedbackInput | null {
  if (!draft.reason) {
    return null;
  }
  return {
    reason: draft.reason,
    note: draft.note.trim().slice(0, MAX_FEEDBACK_NOTE_LENGTH),
    shareConversation: draft.shareConversation,
  };
}

export function describeFeedbackError(
  error: unknown,
  target: 'helpful' | 'unhelpful',
): ChatFeedbackErrorView {
  const defaultTitle =
    target === 'helpful' ? 'Chưa gửi được đánh giá' : 'Chưa gửi được phản hồi';
  const defaultBody =
    target === 'helpful'
      ? 'Câu trả lời và trạng thái đánh giá trước đó vẫn được giữ.'
      : 'Lý do, ghi chú và lựa chọn đính kèm vẫn được giữ. Bạn có thể gửi lại.';

  if (error instanceof ApiError) {
    if (error.status === 401 || error.code === 'UNAUTHORIZED' || error.code === 'SESSION_INVALID') {
      return {
        kind: 'auth',
        title: 'Cần đăng nhập',
        message: specificFeedbackMessage(
          error,
          'Bạn cần đăng nhập để gửi đánh giá về câu trả lời.',
        ),
        code: error.code,
        requestId: error.requestId,
        actionHref: '#login',
        actionLabel: 'Đăng nhập',
        canRetry: false,
      };
    }
    if (error.code === 'HEALTH_CONSENT_REQUIRED' || error.code === 'CONSENT_REQUIRED') {
      return {
        kind: 'consent',
        title: 'Cần đồng ý xử lý dữ liệu',
        message: specificFeedbackMessage(
          error,
          'Bạn cần đồng ý điều khoản xử lý dữ liệu sức khỏe trước khi gửi phản hồi.',
        ),
        code: error.code,
        requestId: error.requestId,
        actionType: 'recheck-consent',
        actionLabel: 'Xác nhận điều khoản',
        canRetry: false,
      };
    }
    if (error.code === 'CSRF_INVALID' || error.code === 'CSRF_MISSING') {
      return {
        kind: 'retryable',
        title: defaultTitle,
        message: specificFeedbackMessage(error, defaultBody),
        code: error.code,
        requestId: error.requestId,
        canRetry: true,
      };
    }
    if (error.status === 400) {
      return {
        kind: 'validation',
        title: defaultTitle,
        message: specificFeedbackMessage(error, defaultBody),
        code: error.code,
        requestId: error.requestId,
        canRetry: true,
      };
    }
    if (error.status === 404) {
      return {
        kind: 'not_found',
        title: defaultTitle,
        message: specificFeedbackMessage(
          error,
          'Không tìm thấy câu trả lời trên máy chủ để lưu phản hồi.',
        ),
        code: error.code,
        requestId: error.requestId,
        canRetry: false,
      };
    }
    return {
      kind: 'retryable',
      title: defaultTitle,
      message: specificFeedbackMessage(error, defaultBody),
      code: error.code,
      requestId: error.requestId,
      canRetry: true,
    };
  }

  return {
    kind: 'retryable',
    title: defaultTitle,
    message: defaultBody,
    canRetry: true,
  };
}
