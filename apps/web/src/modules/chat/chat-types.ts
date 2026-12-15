import type {
  CareLevel,
  FacilitySummary,
  SafetyDecision,
  SourceReference,
} from '@health/contracts';

export interface ChatSafetyPayload extends SafetyDecision {
  sessionId?: string | undefined;
  userMessageId?: string | undefined;
  facilities?: FacilitySummary[];
}

export interface ChatErrorPayload {
  code?: string;
  message?: string;
  canRetry?: boolean;
}

export interface ChatDonePayload {
  status?:
    | 'COMPLETED'
    | 'EMERGENCY_HANDLED'
    | 'CLARIFICATION_NEEDED'
    | 'OUT_OF_SCOPE'
    | 'FALLBACK_SAFETY_RETAINED'
    | 'FAILED'
    | string;
  assistantMessageId?: string | undefined;
  careLevel?: CareLevel | null;
  specialties?: string[];
  missingFields?: string[];
}

export type ChatSseEvent =
  | { type: 'safety'; data: ChatSafetyPayload }
  | { type: 'token'; data: string }
  | { type: 'sources'; data: SourceReference[] }
  | { type: 'error'; data: ChatErrorPayload }
  | { type: 'done'; data: ChatDonePayload };

export type AssistantTurnKind =
  | 'sending'
  | 'streaming_pending'
  | 'streaming_checked'
  | 'completed'
  | 'clarify'
  | 'no_source'
  | 'blocked'
  | 'error'
  | 'emergency';

export interface ChatSessionMessage {
  id: string;
  sessionId: string;
  role: 'user' | 'assistant' | string;
  content: string;
  createdAt: string;
}

export interface ChatSessionSummary {
  id: string;
  userId: string;
  createdAt: string;
  messageCount: number;
  lastMessageAt: string | null;
}

export type ChatRouteState =
  | { mode: 'chat' }
  | { mode: 'history' }
  | { mode: 'session'; sessionId: string };

export interface HistoryErrorView {
  kind: 'auth' | 'consent' | 'not_found' | 'forbidden' | 'retryable';
  title: string;
  message: string;
  code?: string | undefined;
  requestId?: string | undefined;
  actionHref?: string | undefined;
  actionLabel?: string | undefined;
  actionType?: 'recheck-consent' | undefined;
  canRetry: boolean;
}

export type ChatErrorActionType = 'recheck-consent' | 'retry-expired';

export interface ChatUserTurn {
  id: string;
  role: 'user';
  text: string;
  timestamp: string;
}

export interface ChatAssistantTurn {
  id: string;
  role: 'assistant';
  kind: AssistantTurnKind;
  timestamp: string;
  text: string;
  userMessageId?: string | undefined;
  assistantMessageId?: string | undefined;
  safety?: ChatSafetyPayload;
  sources: SourceReference[];
  specialties: string[];
  missingFields: string[];
  errorTitle?: string | undefined;
  errorMessage?: string | undefined;
  errorCode?: string | undefined;
  errorRequestId?: string | undefined;
  errorActionHref?: string | undefined;
  errorActionLabel?: string | undefined;
  errorActionType?: ChatErrorActionType | undefined;
  canRetry?: boolean | undefined;
}

export type ChatTurn = ChatUserTurn | ChatAssistantTurn;

export type ChatUnhelpfulReason = 'INCORRECT' | 'IRRELEVANT_SOURCE' | 'UNCLEAR' | 'OTHER';

export type ChatFeedbackReason = 'HELPFUL' | ChatUnhelpfulReason;

export interface ChatFeedbackInput {
  reason: ChatFeedbackReason;
  note: string;
  shareConversation: boolean;
}

export interface ChatFeedbackRecord {
  id: string;
  reason: string;
  note: string;
  sharedQuestion: string | null;
  sharedAnswer: string | null;
  createdAt: string;
}

export type ChatFeedbackStatus =
  | 'idle'
  | 'form_open'
  | 'submitting_helpful'
  | 'submitting_unhelpful'
  | 'submitted_helpful'
  | 'submitted_unhelpful'
  | 'error_helpful'
  | 'error_unhelpful';

export interface ChatFeedbackDraft {
  reason: ChatUnhelpfulReason | null;
  note: string;
  shareConversation: boolean;
}

export interface ChatFeedbackErrorView {
  kind: 'auth' | 'consent' | 'validation' | 'not_found' | 'retryable';
  title: string;
  message: string;
  code?: string | undefined;
  requestId?: string | undefined;
  actionHref?: string | undefined;
  actionLabel?: string | undefined;
  actionType?: 'recheck-consent' | undefined;
  canRetry: boolean;
}
