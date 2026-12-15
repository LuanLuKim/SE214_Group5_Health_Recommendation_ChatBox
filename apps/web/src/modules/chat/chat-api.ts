import { getJson, postEventStream, sendJson } from '../../lib/api';
import type {
  ChatFeedbackInput,
  ChatFeedbackRecord,
  ChatSessionSummary,
  ChatSessionMessage,
  ChatSseEvent,
} from './chat-types';

export interface StreamChatOptions {
  message: string;
  sessionId?: string | null;
  facts?: string[];
  retryMessageId?: string | undefined;
  signal?: AbortSignal;
  onEvent: (event: ChatSseEvent) => void;
}

export function parseSseDataLine(line: string): ChatSseEvent | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith('data:')) {
    return null;
  }
  const rawJson = trimmed.slice(5).trim();
  if (!rawJson) {
    return null;
  }
  try {
    const parsed = JSON.parse(rawJson) as Partial<ChatSseEvent>;
    if (!parsed || typeof parsed.type !== 'string') {
      return null;
    }
    if (
      parsed.type === 'safety' ||
      parsed.type === 'token' ||
      parsed.type === 'sources' ||
      parsed.type === 'error' ||
      parsed.type === 'done'
    ) {
      return parsed as ChatSseEvent;
    }
    return null;
  } catch {
    return null;
  }
}

export async function consumeSseStream(
  body: ReadableStream<Uint8Array>,
  onEvent: (event: ChatSseEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      if (signal?.aborted) {
        break;
      }
      const { value, done } = await reader.read();
      if (done) {
        break;
      }
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        const event = parseSseDataLine(line);
        if (event) {
          onEvent(event);
        }
      }
    }
    if (buffer.trim()) {
      const event = parseSseDataLine(buffer);
      if (event) {
        onEvent(event);
      }
    }
  } finally {
    reader.releaseLock();
  }
}

export async function streamChatMessage({
  message,
  sessionId,
  facts,
  retryMessageId,
  signal,
  onEvent,
}: StreamChatOptions): Promise<void> {
  const requestBody: Record<string, unknown> = {
    sessionId: sessionId ?? null,
    message,
  };
  if (facts && facts.length > 0) {
    requestBody.facts = facts;
  }
  if (retryMessageId) {
    requestBody.retryMessageId = retryMessageId;
  }
  const body = await postEventStream('/api/v1/chat/messages', requestBody, signal);
  await consumeSseStream(body, onEvent, signal);
}

/** Loads persisted messages in an existing chat session to recover from stale retry states. */
export async function fetchChatSessionMessages(
  sessionId: string,
  signal?: AbortSignal,
): Promise<ChatSessionMessage[]> {
  const { data } = await getJson<ChatSessionMessage[]>(
    `/api/v1/chat/sessions/${encodeURIComponent(sessionId)}/messages`,
    signal,
  );
  return Array.isArray(data) ? data : [];
}

/** Submits anonymous feedback for a persisted assistant message with CSRF protection (UC-08). */
export async function submitChatFeedback(
  messageId: string,
  input: ChatFeedbackInput,
  signal?: AbortSignal,
): Promise<ChatFeedbackRecord> {
  const { data } = await sendJson<ChatFeedbackRecord>(
    'POST',
    `/api/v1/chat/messages/${encodeURIComponent(messageId)}/feedback`,
    input,
    signal,
  );
  return data;
}

/** Lists chat sessions owned by the currently authenticated user (UC-09). */
export async function fetchChatSessions(signal?: AbortSignal): Promise<ChatSessionSummary[]> {
  const { data } = await getJson<ChatSessionSummary[]>('/api/v1/chat/sessions', signal);
  return Array.isArray(data) ? data : [];
}

/** Fetches metadata for a single chat session owned by the current user (UC-09). */
export async function fetchChatSession(
  sessionId: string,
  signal?: AbortSignal,
): Promise<ChatSessionSummary> {
  const { data } = await getJson<ChatSessionSummary>(
    `/api/v1/chat/sessions/${encodeURIComponent(sessionId)}`,
    signal,
  );
  return data;
}

/** Permanently deletes a chat session via CSRF-protected DELETE request (UC-09). */
export async function deleteChatSession(sessionId: string, signal?: AbortSignal): Promise<void> {
  await sendJson<void>(
    'DELETE',
    `/api/v1/chat/sessions/${encodeURIComponent(sessionId)}`,
    undefined,
    signal,
  );
}
