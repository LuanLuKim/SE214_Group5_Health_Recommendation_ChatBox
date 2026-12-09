import { postEventStream } from '../../lib/api';
import type { ChatSseEvent } from './chat-types';

export interface StreamChatOptions {
  message: string;
  sessionId?: string | null;
  facts?: string[];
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
  signal,
  onEvent,
}: StreamChatOptions): Promise<void> {
  const body = await postEventStream(
    '/api/v1/chat/messages',
    {
      sessionId: sessionId ?? null,
      message,
      facts: facts && facts.length > 0 ? facts : undefined,
    },
    signal,
  );
  await consumeSseStream(body, onEvent, signal);
}
