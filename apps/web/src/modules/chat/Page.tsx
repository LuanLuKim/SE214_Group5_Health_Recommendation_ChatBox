import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ChatHeader } from './ChatHeader';
import { ChatTurnItem, ChatWelcomeCard } from './ChatMessageCard';
import { streamChatMessage } from './chat-api';
import {
  applySseEventToAssistantTurn,
  createTurnPair,
  describeChatError,
  updateAssistantTurnInList,
} from './chat-state';
import type { ChatTurn } from './chat-types';

export default function Page() {
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [draft, setDraft] = useState('');
  const [sessionId] = useState<string | null>(null);
  const [phase, setPhase] = useState<'idle' | 'sending' | 'streaming'>('idle');
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const lastTurn = turns[turns.length - 1];
  const isEmergencyEnded = lastTurn?.role === 'assistant' && lastTurn.kind === 'emergency';
  const hasActiveError = lastTurn?.role === 'assistant' && lastTurn.kind === 'error';
  const isBusy = phase !== 'idle';

  async function submitMessage(text: string, existingPair?: { assistantId: string }) {
    const trimmed = text.trim();
    if (!trimmed || isBusy) {
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    let assistantId: string;
    if (existingPair) {
      assistantId = existingPair.assistantId;
      setTurns((prev) =>
        updateAssistantTurnInList(
          prev,
          assistantId,
          ({
            errorMessage: _ignoredMessage,
            errorCode: _ignoredCode,
            errorRequestId: _ignoredRequestId,
            errorActionHref: _ignoredHref,
            errorActionLabel: _ignoredLabel,
            ...rest
          }) => ({
            ...rest,
            kind: 'sending',
            text: '',
          }),
        ),
      );
    } else {
      const { userTurn, assistantTurn } = createTurnPair(trimmed);
      assistantId = assistantTurn.id;
      setTurns((prev) => [...prev, userTurn, assistantTurn]);
      setDraft('');
    }

    setPhase('sending');

    try {
      await streamChatMessage({
        message: trimmed,
        sessionId,
        signal: controller.signal,
        onEvent: (event) => {
          if (event.type === 'safety' || event.type === 'token') {
            setPhase('streaming');
          }
          setTurns((prev) =>
            updateAssistantTurnInList(prev, assistantId, (turn) =>
              applySseEventToAssistantTurn(turn, event),
            ),
          );
        },
      });
    } catch (error) {
      if (controller.signal.aborted) {
        return;
      }
      const described = describeChatError(error);
      setTurns((prev) =>
        updateAssistantTurnInList(prev, assistantId, (turn) => ({
          ...turn,
          kind: 'error',
          errorMessage: described.message,
          errorCode: described.code,
          errorRequestId: described.requestId,
          errorActionHref: described.actionHref,
          errorActionLabel: described.actionLabel,
          canRetry: described.canRetry,
        })),
      );
    } finally {
      if (!controller.signal.aborted) {
        setPhase('idle');
      }
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.trim() || isBusy || hasActiveError || isEmergencyEnded) {
      return;
    }
    void submitMessage(draft);
  }

  function handleRetry(assistantIndex: number) {
    if (isBusy) return;
    const assistantTurn = turns[assistantIndex];
    if (!assistantTurn || assistantTurn.role !== 'assistant') return;
    const previousUserTurn = [...turns.slice(0, assistantIndex)]
      .reverse()
      .find((item) => item.role === 'user');
    if (!previousUserTurn || previousUserTurn.role !== 'user') return;
    void submitMessage(previousUserTurn.text, { assistantId: assistantTurn.id });
  }

  const helperText = isBusy
    ? 'Đang xử lý lượt hiện tại.'
    : hasActiveError
      ? 'Bạn có thể thử lại lượt vừa gửi.'
      : 'Chỉ chia sẻ thông tin cần thiết cho câu hỏi.';

  return (
    <div className="chat-page">
      <ChatHeader />

      <main id="main-content" className="chat-main" tabIndex={-1}>
        <div className="chat-container">
          <div className="chat-page-header">
            <div>
              <h1 id="heading-chat">Trò chuyện</h1>
              <p className="chat-subtitle">Trợ lý Sức khỏe AI</p>
            </div>
            <button
              type="button"
              className="chat-history-link"
              disabled
              title="Lịch sử hội thoại (UC-09) sẽ được kích hoạt ở giai đoạn tiếp theo"
            >
              Lịch sử
            </button>
          </div>

          <section className="chat-thread" aria-label="Nội dung hội thoại">
            {turns.length === 0 ? (
              <ChatWelcomeCard />
            ) : (
              turns.map((turn, index) => (
                <ChatTurnItem
                  key={turn.id}
                  turn={turn}
                  onRetry={
                    turn.role === 'assistant' && turn.kind === 'error'
                      ? () => handleRetry(index)
                      : undefined
                  }
                />
              ))
            )}
          </section>

          {!isEmergencyEnded && (
            <form className="chat-composer" onSubmit={handleSubmit}>
              <label className="chat-composer-label" htmlFor="chat-message-input">
                Tin nhắn
              </label>
              <div className="chat-composer-row">
                <input
                  id="chat-message-input"
                  className="chat-composer-input"
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={
                    phase === 'sending' ? 'Đang gửi tin nhắn...' : 'Nhập câu hỏi của bạn...'
                  }
                  disabled={isBusy || hasActiveError}
                  maxLength={4000}
                />
                <button
                  type="submit"
                  className={`chat-send-button${
                    phase === 'sending' ? ' chat-send-button-sending' : ''
                  }`}
                  disabled={isBusy || hasActiveError || !draft.trim()}
                >
                  {phase === 'sending' ? 'Đang gửi...' : 'Gửi'}
                </button>
              </div>
              <p className="chat-composer-helper">{helperText}</p>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
