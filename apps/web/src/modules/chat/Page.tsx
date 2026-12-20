import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CustomerLayout } from '../customer/CustomerLayout';
import { ChatHistoryView } from './ChatHistoryView';
import { ChatTurnItem, ChatWelcomeCard } from './ChatMessageCard';
import { fetchChatSessionMessages, streamChatMessage } from './chat-api';
import {
  applyErrorToAssistantTurn,
  applySseEventToAssistantTurn,
  buildChatRouteHash,
  createTurnPair,
  describeChatError,
  extractSessionIdFromEvent,
  finalizeInterruptedStream,
  mapSessionMessagesToTurns,
  parseChatRoute,
  requestAccountSessionRefresh,
  updateAssistantTurnInList,
} from './chat-state';
import type { ChatRouteState, ChatTurn } from './chat-types';

function readInitialChatRoute(): ChatRouteState {
  return parseChatRoute(typeof window !== 'undefined' ? window.location.hash : '#chat');
}

export default function Page() {
  const [route, setRoute] = useState<ChatRouteState>(readInitialChatRoute);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [draft, setDraft] = useState('');
  const [sessionId, setSessionId] = useState<string | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const [phase, setPhase] = useState<'idle' | 'sending' | 'streaming'>('idle');
  const abortRef = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseChatRoute(window.location.hash));
    };
    window.addEventListener('hashchange', onHashChange);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
    };
  }, []);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  function navigateChatRoute(next: ChatRouteState) {
    const nextHash = buildChatRouteHash(next);
    if (typeof window !== 'undefined' && window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
    setRoute(next);
  }

  const lastTurn = turns[turns.length - 1];
  const isEmergencyEnded = lastTurn?.role === 'assistant' && lastTurn.kind === 'emergency';
  const hasActiveError = lastTurn?.role === 'assistant' && lastTurn.kind === 'error';
  const hasRetryableError = hasActiveError && lastTurn.canRetry !== false;
  const hasBlockingError = hasActiveError && lastTurn.canRetry === false;
  const isBusy = phase !== 'idle';
  const isComposerDisabled = isBusy || hasActiveError;

  useEffect(() => {
    if (isComposerDisabled) {
      inputRef.current?.blur();
    }
  }, [isComposerDisabled]);

  async function submitMessage(
    text: string,
    existingPair?: { assistantId: string; retryMessageId?: string | undefined },
  ) {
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
            errorTitle: _ignoredTitle,
            errorMessage: _ignoredMessage,
            errorCode: _ignoredCode,
            errorRequestId: _ignoredRequestId,
            errorActionHref: _ignoredHref,
            errorActionLabel: _ignoredLabel,
            errorActionType: _ignoredActionType,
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
        sessionId: sessionIdRef.current ?? sessionId,
        retryMessageId: existingPair?.retryMessageId,
        signal: controller.signal,
        onEvent: (event) => {
          const incomingSessionId = extractSessionIdFromEvent(event);
          if (incomingSessionId && sessionIdRef.current !== incomingSessionId) {
            sessionIdRef.current = incomingSessionId;
            setSessionId(incomingSessionId);
          }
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
      if (!controller.signal.aborted) {
        setTurns((prev) => updateAssistantTurnInList(prev, assistantId, finalizeInterruptedStream));
      }
    } catch (error) {
      if (controller.signal.aborted) {
        return;
      }
      const described = describeChatError(error, {
        hasRetryMessageId: Boolean(existingPair?.retryMessageId),
      });
      setTurns((prev) =>
        updateAssistantTurnInList(prev, assistantId, (turn) =>
          applyErrorToAssistantTurn(turn, described),
        ),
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
    void submitMessage(previousUserTurn.text, {
      assistantId: assistantTurn.id,
      retryMessageId: assistantTurn.userMessageId,
    });
  }

  async function handleReloadSession() {
    const activeSessionId = sessionIdRef.current ?? sessionId;
    if (!activeSessionId || isBusy) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setPhase('sending');

    try {
      const messages = await fetchChatSessionMessages(activeSessionId, controller.signal);
      if (!controller.signal.aborted) {
        setTurns(mapSessionMessagesToTurns(messages));
      }
    } catch (error) {
      if (controller.signal.aborted) {
        return;
      }
      const described = describeChatError(error);
      setTurns((prev) => {
        const lastTurnItem = prev[prev.length - 1];
        if (!lastTurnItem || lastTurnItem.role !== 'assistant') {
          return prev;
        }
        return updateAssistantTurnInList(prev, lastTurnItem.id, (turn) =>
          applyErrorToAssistantTurn(turn, {
            ...described,
            actionType: described.actionType ?? 'retry-expired',
            canRetry: false,
            clearUserMessageId: true,
          }),
        );
      });
    } finally {
      if (!controller.signal.aborted) {
        setPhase('idle');
      }
    }
  }

  function handleStartNewSession() {
    abortRef.current?.abort();
    sessionIdRef.current = null;
    setSessionId(null);
    setTurns([]);
    setDraft('');
    setPhase('idle');
  }

  const activeSessionId = sessionIdRef.current ?? sessionId;

  const helperText = isBusy
    ? 'Đang xử lý lượt hiện tại.'
    : hasRetryableError
      ? 'Bạn có thể thử lại lượt vừa gửi.'
      : hasBlockingError
        ? 'Vui lòng hoàn tất yêu cầu trên để tiếp tục trò chuyện.'
        : 'Chỉ chia sẻ thông tin cần thiết cho câu hỏi.';

  return (
    <CustomerLayout active="chat">
      <div className="chat-page">
        <main id="main-content" className="chat-main" tabIndex={-1}>
          {/* Keep feedback and drafts mounted until a new conversation starts or this one is deleted. */}
          <div className="chat-container" hidden={route.mode !== 'chat'}>
            <div className="chat-page-header">
              <div>
                <h1 id="heading-chat">Trò chuyện</h1>
                <p className="chat-subtitle">Trợ lý Sức khỏe AI</p>
              </div>
              <a
                href={buildChatRouteHash({ mode: 'history' })}
                className="chat-history-link"
                onClick={(event) => {
                  event.preventDefault();
                  navigateChatRoute({ mode: 'history' });
                }}
              >
                Lịch sử
              </a>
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
                    onRecheckConsent={
                      turn.role === 'assistant' &&
                      (turn.kind === 'error' || turn.kind === 'completed')
                        ? requestAccountSessionRefresh
                        : undefined
                    }
                    onReloadSession={
                      turn.role === 'assistant' && turn.kind === 'error' && activeSessionId
                        ? () => {
                            void handleReloadSession();
                          }
                        : undefined
                    }
                    onStartNewSession={
                      turn.role === 'assistant' && turn.kind === 'error'
                        ? handleStartNewSession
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
                    ref={inputRef}
                    id="chat-message-input"
                    className="chat-composer-input"
                    type="text"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={
                      phase === 'sending' ? 'Đang gửi tin nhắn...' : 'Nhập câu hỏi của bạn...'
                    }
                    disabled={isComposerDisabled}
                    aria-disabled={isComposerDisabled}
                    {...(isComposerDisabled ? { tabIndex: -1 } : {})}
                    onMouseDown={(event) => {
                      if (isComposerDisabled) {
                        event.preventDefault();
                      }
                    }}
                    onFocus={(event) => {
                      if (isComposerDisabled) {
                        event.currentTarget.blur();
                      }
                    }}
                    maxLength={4000}
                  />
                  <button
                    type="submit"
                    className={`chat-send-button${
                      phase === 'sending' ? ' chat-send-button-sending' : ''
                    }`}
                    disabled={isComposerDisabled || !draft.trim()}
                  >
                    {phase === 'sending' ? 'Đang gửi...' : 'Gửi'}
                  </button>
                </div>
                <p className="chat-composer-helper">{helperText}</p>
              </form>
            )}
          </div>
          {route.mode !== 'chat' && (
            <div className="chat-container">
              <ChatHistoryView
                route={route}
                onNavigate={navigateChatRoute}
                onSessionDeleted={(deletedId) => {
                  if ((sessionIdRef.current ?? sessionId) === deletedId) {
                    handleStartNewSession();
                  }
                }}
              />
            </div>
          )}
        </main>
      </div>
    </CustomerLayout>
  );
}
