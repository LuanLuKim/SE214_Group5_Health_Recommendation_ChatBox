import { useEffect, useRef, useState } from 'react';
import { AssistantAnswer } from './ChatMessageCard';
import {
  deleteChatSession,
  fetchChatSession,
  fetchChatSessionMessages,
  fetchChatSessions,
} from './chat-api';
import {
  buildChatRouteHash,
  describeHistoryDeleteError,
  describeHistoryListError,
  describeHistorySessionError,
  formatDateTimeDdMmYyyy24h,
  formatSessionSummary,
  formatSessionTitle,
  mapSessionMessagesToTurns,
  requestAccountSessionRefresh,
  sortSessionsNewestFirst,
} from './chat-state';
import type {
  ChatRouteState,
  ChatSessionSummary,
  ChatTurn,
  HistoryErrorView,
} from './chat-types';

export interface ChatDeleteTarget {
  id: string;
  title: string;
  timestampLabel: string;
}

export function ChatDeleteConfirmModal({
  target,
  deleting,
  onCancel,
  onConfirm,
}: {
  target: ChatDeleteTarget;
  deleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const targetLine = target.timestampLabel
    ? `${target.title} · ${target.timestampLabel}`
    : target.title;

  return (
    <div
      className="chat-modal-backdrop"
      role="presentation"
      onClick={deleting ? undefined : onCancel}
    >
      <div
        className="chat-modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="chat-delete-modal-title"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="chat-delete-modal-title" className="chat-modal-title">
          {deleting ? 'Đang xóa cuộc trò chuyện...' : 'Xóa cuộc trò chuyện này?'}
        </h2>
        <p className="chat-modal-target">{targetLine}</p>
        <p className="chat-modal-body">
          {deleting
            ? 'Đang chờ máy chủ xác nhận.'
            : 'Thao tác này xóa vĩnh viễn phiên và các tin nhắn trong phiên. Bạn sẽ không thể khôi phục.'}
        </p>
        <div className="chat-modal-actions">
          <button
            type="button"
            className="chat-outline-button"
            disabled={deleting}
            onClick={onCancel}
          >
            Hủy
          </button>
          <button
            type="button"
            className="chat-danger-button"
            disabled={deleting}
            onClick={onConfirm}
          >
            {deleting ? 'Đang xóa...' : 'Xóa vĩnh viễn'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function HistoryErrorAlert({
  error,
  onRetry,
  onRecheckConsent,
}: {
  error: HistoryErrorView;
  onRetry?: (() => void) | undefined;
  onRecheckConsent?: (() => void) | undefined;
}) {
  const hasAction =
    (error.actionHref && error.actionLabel) ||
    error.actionType === 'recheck-consent' ||
    (error.canRetry && onRetry);

  return (
    <div className="chat-history-error-stack">
      <article className="chat-card chat-card-danger" role="alert">
        <div className="chat-danger-title">{error.title}</div>
        <p className="chat-body-text">{error.message}</p>
        {(error.code || error.requestId) && (
          <div className="chat-source-meta">
            {[
              error.code ? `Mã lỗi: ${error.code}` : null,
              error.requestId ? `Mã yêu cầu: ${error.requestId}` : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </div>
        )}
      </article>
      {hasAction && (
        <div className="chat-history-cta-wrap">
          {error.actionHref && error.actionLabel ? (
            <a className="chat-primary-button chat-action-link" href={error.actionHref}>
              {error.actionLabel}
            </a>
          ) : error.actionType === 'recheck-consent' ? (
            <button type="button" className="chat-primary-button" onClick={onRecheckConsent}>
              {error.actionLabel || 'Xác nhận điều khoản'}
            </button>
          ) : (
            error.canRetry &&
            onRetry && (
              <button type="button" className="chat-primary-button" onClick={onRetry}>
                Thử lại
              </button>
            )
          )}
        </div>
      )}
    </div>
  );
}

export function ChatHistoryListPanel({
  sessions,
  loading,
  error,
  deleteSuccess,
  deleteError,
  onBackToChat,
  onRetryList,
  onRetryDelete,
  onRecheckConsent,
  onOpenSession,
  onRequestDelete,
}: {
  sessions: readonly ChatSessionSummary[];
  loading: boolean;
  error: HistoryErrorView | null;
  deleteSuccess: boolean;
  deleteError: HistoryErrorView | null;
  onBackToChat?: (() => void) | undefined;
  onRetryList?: (() => void) | undefined;
  onRetryDelete?: (() => void) | undefined;
  onRecheckConsent?: (() => void) | undefined;
  onOpenSession: (session: ChatSessionSummary, title: string) => void;
  onRequestDelete: (session: ChatSessionSummary, title: string) => void;
}) {
  return (
    <div className="chat-history-screen">
      <div className="chat-history-header">
        <nav className="chat-breadcrumb" aria-label="Đường dẫn">
          <a
            href="#chat"
            onClick={
              onBackToChat
                ? (event) => {
                    event.preventDefault();
                    onBackToChat();
                  }
                : undefined
            }
          >
            Trò chuyện
          </a>
          <span aria-hidden="true">/</span>
          <span aria-current="page">Lịch sử</span>
        </nav>
        <h1 id="heading-chat-history">Lịch sử trò chuyện</h1>
        <p className="chat-subtitle">Các cuộc trò chuyện của bạn · Mới nhất trước</p>
      </div>

      {deleteSuccess && (
        <div className="chat-card chat-success-banner" role="status" aria-live="polite">
          <span className="chat-success-check" aria-hidden="true">
            ✓
          </span>
          <div>
            <div className="chat-success-title">Đã xóa cuộc trò chuyện</div>
            <div className="chat-success-subtitle">Danh sách đã cập nhật.</div>
          </div>
        </div>
      )}

      {deleteError && (
        <HistoryErrorAlert
          error={deleteError}
          onRetry={onRetryDelete}
          onRecheckConsent={onRecheckConsent}
        />
      )}

      {loading ? (
        <article className="chat-card chat-card-mint" role="status" aria-live="polite">
          <div className="chat-status-title">Đang tải lịch sử...</div>
          <p className="chat-status-body">Đang lấy danh sách cuộc trò chuyện của bạn.</p>
        </article>
      ) : error ? (
        <HistoryErrorAlert
          error={error}
          onRetry={onRetryList}
          onRecheckConsent={onRecheckConsent}
        />
      ) : sessions.length === 0 ? (
        <div className="chat-history-empty-stack">
          <article className="chat-card chat-card-mint" role="status">
            <div className="chat-status-title">Bạn chưa có cuộc trò chuyện nào.</div>
            <p className="chat-status-body">Các phiên đã lưu sẽ xuất hiện tại đây.</p>
          </article>
          <div className="chat-history-cta-wrap">
            <a
              href="#chat"
              className="chat-primary-button chat-action-link"
              onClick={
                onBackToChat
                  ? (event) => {
                      event.preventDefault();
                      onBackToChat();
                    }
                  : undefined
              }
            >
              Về trò chuyện
            </a>
          </div>
        </div>
      ) : (
        <ul className="chat-history-list" aria-label="Danh sách phiên hội thoại">
          {sessions.map((session, index) => {
            const title = formatSessionTitle(index, sessions.length);
            const timestampLabel = formatDateTimeDdMmYyyy24h(
              session.lastMessageAt ?? session.createdAt,
            );
            const summaryLabel = formatSessionSummary(session.messageCount);

            return (
              <li key={session.id} className="chat-card chat-card-white chat-history-item">
                <div className="chat-history-item-title">{title}</div>
                {timestampLabel && <div className="chat-history-timestamp">{timestampLabel}</div>}
                <div className="chat-history-summary">{summaryLabel}</div>
                <div className="chat-history-item-actions">
                  <button
                    type="button"
                    className="chat-outline-button"
                    onClick={() => onOpenSession(session, title)}
                  >
                    Mở
                  </button>
                  <button
                    type="button"
                    className="chat-outline-button"
                    onClick={() => onRequestDelete(session, title)}
                  >
                    Xóa
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function ChatHistoryDetailPanel({
  title,
  session,
  turns,
  loading,
  error,
  deleteError,
  onBackToChat,
  onBackToList,
  onRetryDetail,
  onRetryDelete,
  onRecheckConsent,
  onRequestDelete,
}: {
  title: string;
  session: ChatSessionSummary | null;
  turns: readonly ChatTurn[];
  loading: boolean;
  error: HistoryErrorView | null;
  deleteError: HistoryErrorView | null;
  onBackToChat?: (() => void) | undefined;
  onBackToList?: (() => void) | undefined;
  onRetryDetail?: (() => void) | undefined;
  onRetryDelete?: (() => void) | undefined;
  onRecheckConsent?: (() => void) | undefined;
  onRequestDelete?: (() => void) | undefined;
}) {
  const isLoaded = !loading && !error && session !== null;
  const headingText = isLoaded ? title : 'Cuộc trò chuyện';
  const timestampLabel = isLoaded
    ? formatDateTimeDdMmYyyy24h(session.lastMessageAt ?? session.createdAt)
    : '';
  const historyHref = buildChatRouteHash({ mode: 'history' });

  return (
    <div className="chat-history-screen">
      <div className="chat-history-header">
        <nav className="chat-breadcrumb" aria-label="Đường dẫn">
          <a
            href="#chat"
            onClick={
              onBackToChat
                ? (event) => {
                    event.preventDefault();
                    onBackToChat();
                  }
                : undefined
            }
          >
            Trò chuyện
          </a>
          <span aria-hidden="true">/</span>
          <a
            href={historyHref}
            onClick={
              onBackToList
                ? (event) => {
                    event.preventDefault();
                    onBackToList();
                  }
                : undefined
            }
          >
            Lịch sử
          </a>
          {isLoaded && (
            <>
              <span aria-hidden="true">/</span>
              <span aria-current="page">Phiên đã lưu</span>
            </>
          )}
        </nav>

        <h1 id="heading-chat-session">{headingText}</h1>
        {timestampLabel && <p className="chat-history-timestamp">{timestampLabel}</p>}

        <div className="chat-history-detail-actions">
          <a
            href={historyHref}
            className="chat-outline-button chat-action-link"
            onClick={
              onBackToList
                ? (event) => {
                    event.preventDefault();
                    onBackToList();
                  }
                : undefined
            }
          >
            Về danh sách
          </a>
          {isLoaded && onRequestDelete && (
            <button type="button" className="chat-outline-button" onClick={onRequestDelete}>
              Xóa phiên
            </button>
          )}
        </div>
      </div>

      {deleteError && (
        <HistoryErrorAlert
          error={deleteError}
          onRetry={onRetryDelete}
          onRecheckConsent={onRecheckConsent}
        />
      )}

      {loading ? (
        <article className="chat-card chat-card-mint" role="status" aria-live="polite">
          <div className="chat-status-title">Đang mở phiên...</div>
          <p className="chat-status-body">Đang tải nội dung cuộc trò chuyện.</p>
        </article>
      ) : error ? (
        <HistoryErrorAlert
          error={error}
          onRetry={error.canRetry ? onRetryDetail : undefined}
          onRecheckConsent={onRecheckConsent}
        />
      ) : turns.length === 0 ? (
        <article className="chat-card chat-card-mint" role="status">
          <div className="chat-status-title">Phiên hội thoại này chưa có tin nhắn.</div>
          <p className="chat-status-body">Bạn có thể quay lại danh sách hoặc bắt đầu lượt hỏi mới.</p>
        </article>
      ) : (
        <section className="chat-thread" aria-label="Nội dung phiên hội thoại đã lưu">
          {turns.map((turn) =>
            turn.role === 'user' ? (
              <div key={turn.id} className="chat-user-row">
                <article
                  className="chat-card chat-card-mint chat-user-bubble"
                  aria-label="Tin nhắn của bạn"
                >
                  <div className="chat-meta">Bạn · {turn.timestamp}</div>
                  <div className="chat-body-text">{turn.text}</div>
                </article>
              </div>
            ) : (
              <article key={turn.id} className="chat-card chat-card-white">
                <div className="chat-meta">Trợ lý Sức khỏe AI · {turn.timestamp}</div>
                <AssistantAnswer text={turn.text} sources={turn.sources} />
                {turn.sources.length === 0 && /\[\d+\]/.test(turn.text) && (
                  <p className="chat-history-disclaimer">
                    Phiên đã lưu chỉ có số trích dẫn. Hãy mở nguồn khi đang trò chuyện.
                  </p>
                )}
              </article>
            ),
          )}
        </section>
      )}
    </div>
  );
}

export function ChatHistoryView({
  route,
  onNavigate,
  onSessionDeleted,
}: {
  route: { mode: 'history' } | { mode: 'session'; sessionId: string };
  onNavigate: (next: ChatRouteState) => void;
  onSessionDeleted?: ((deletedSessionId: string) => void) | undefined;
}) {
  const [sessions, setSessions] = useState<ChatSessionSummary[]>([]);
  const [listLoading, setListLoading] = useState(route.mode === 'history');
  const [listError, setListError] = useState<HistoryErrorView | null>(null);
  const [listReloadToken, setListReloadToken] = useState(0);

  const [detailSession, setDetailSession] = useState<ChatSessionSummary | null>(null);
  const [detailTurns, setDetailTurns] = useState<ChatTurn[]>([]);
  const [detailTitleMap, setDetailTitleMap] = useState<Record<string, string>>({});
  const [detailLoading, setDetailLoading] = useState(route.mode === 'session');
  const [detailError, setDetailError] = useState<HistoryErrorView | null>(null);
  const [detailReloadToken, setDetailReloadToken] = useState(0);

  const [deleteTarget, setDeleteTarget] = useState<ChatDeleteTarget | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteSuccess, setDeleteSuccess] = useState(false);
  const [deleteError, setDeleteError] = useState<HistoryErrorView | null>(null);
  const [deleteFailedTarget, setDeleteFailedTarget] = useState<ChatDeleteTarget | null>(null);

  const listReqIdRef = useRef(0);
  const detailReqIdRef = useRef(0);
  const deletingRef = useRef(false);

  useEffect(() => {
    if (route.mode !== 'history') return;
    const reqId = ++listReqIdRef.current;
    const controller = new AbortController();
    setListLoading(true);
    setListError(null);

    fetchChatSessions(controller.signal)
      .then((data) => {
        if (controller.signal.aborted || reqId !== listReqIdRef.current) return;
        setSessions(sortSessionsNewestFirst(data));
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || reqId !== listReqIdRef.current) return;
        setListError(describeHistoryListError(error));
      })
      .finally(() => {
        if (!controller.signal.aborted && reqId === listReqIdRef.current) {
          setListLoading(false);
        }
      });

    return () => controller.abort();
  }, [route.mode, listReloadToken]);

  useEffect(() => {
    if (route.mode !== 'session') return;
    const targetSessionId = route.sessionId;
    const reqId = ++detailReqIdRef.current;
    const controller = new AbortController();
    setDetailLoading(true);
    setDetailError(null);
    setDetailSession(null);
    setDetailTurns([]);

    Promise.all([
      fetchChatSession(targetSessionId, controller.signal),
      fetchChatSessionMessages(targetSessionId, controller.signal),
    ])
      .then(([sessionMeta, messages]) => {
        if (controller.signal.aborted || reqId !== detailReqIdRef.current) return;
        setDetailSession(sessionMeta);
        setDetailTurns(mapSessionMessagesToTurns(messages));
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || reqId !== detailReqIdRef.current) return;
        setDetailError(describeHistorySessionError(error));
      })
      .finally(() => {
        if (!controller.signal.aborted && reqId === detailReqIdRef.current) {
          setDetailLoading(false);
        }
      });

    return () => controller.abort();
  }, [route.mode === 'session' ? route.sessionId : null, detailReloadToken]);

  useEffect(() => {
    if (!deleteTarget) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !deletingRef.current) {
        setDeleteTarget(null);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [deleteTarget]);

  function openDeleteModal(session: ChatSessionSummary, title: string) {
    setDeleteSuccess(false);
    setDeleteError(null);
    setDeleteFailedTarget(null);
    setDeleteTarget({
      id: session.id,
      title,
      timestampLabel: formatDateTimeDdMmYyyy24h(session.lastMessageAt ?? session.createdAt),
    });
  }

  async function executeDelete(target: ChatDeleteTarget) {
    if (deletingRef.current) return;
    deletingRef.current = true;
    setIsDeleting(true);
    setDeleteSuccess(false);
    setDeleteError(null);
    setDeleteFailedTarget(null);
    setDeleteTarget(target);

    try {
      await deleteChatSession(target.id);
      setSessions((prev) => prev.filter((item) => item.id !== target.id));
      setDeleteTarget(null);
      setDeleteSuccess(true);
      onSessionDeleted?.(target.id);
      if (route.mode === 'session') {
        setListReloadToken((value) => value + 1);
        onNavigate({ mode: 'history' });
      }
    } catch (error: unknown) {
      setDeleteTarget(null);
      setDeleteFailedTarget(target);
      setDeleteError(describeHistoryDeleteError(error));
    } finally {
      deletingRef.current = false;
      setIsDeleting(false);
    }
  }

  const activeDetailTitle =
    route.mode === 'session'
      ? (detailTitleMap[route.sessionId] ??
        (() => {
          const foundIndex = sessions.findIndex((item) => item.id === route.sessionId);
          return foundIndex >= 0
            ? formatSessionTitle(foundIndex, sessions.length)
            : 'Cuộc trò chuyện';
        })())
      : 'Cuộc trò chuyện';

  return (
    <>
      {route.mode === 'history' ? (
        <ChatHistoryListPanel
          sessions={sessions}
          loading={listLoading}
          error={listError}
          deleteSuccess={deleteSuccess}
          deleteError={deleteError}
          onBackToChat={() => onNavigate({ mode: 'chat' })}
          onRetryList={() => {
            setDeleteSuccess(false);
            setListReloadToken((value) => value + 1);
          }}
          onRetryDelete={
            deleteFailedTarget ? () => void executeDelete(deleteFailedTarget) : undefined
          }
          onRecheckConsent={requestAccountSessionRefresh}
          onOpenSession={(session, title) => {
            setDeleteSuccess(false);
            setDeleteError(null);
            setDeleteFailedTarget(null);
            setDetailTitleMap((prev) => ({ ...prev, [session.id]: title }));
            onNavigate({ mode: 'session', sessionId: session.id });
          }}
          onRequestDelete={openDeleteModal}
        />
      ) : (
        <ChatHistoryDetailPanel
          title={activeDetailTitle}
          session={detailSession}
          turns={detailTurns}
          loading={detailLoading}
          error={detailError}
          deleteError={deleteError}
          onBackToChat={() => {
            setDeleteSuccess(false);
            setDeleteError(null);
            setDeleteFailedTarget(null);
            onNavigate({ mode: 'chat' });
          }}
          onBackToList={() => {
            setDeleteSuccess(false);
            setDeleteError(null);
            setDeleteFailedTarget(null);
            onNavigate({ mode: 'history' });
          }}
          onRetryDetail={() => setDetailReloadToken((value) => value + 1)}
          onRetryDelete={
            deleteFailedTarget ? () => void executeDelete(deleteFailedTarget) : undefined
          }
          onRecheckConsent={requestAccountSessionRefresh}
          onRequestDelete={
            detailSession ? () => openDeleteModal(detailSession, activeDetailTitle) : undefined
          }
        />
      )}

      {deleteTarget && (
        <ChatDeleteConfirmModal
          target={deleteTarget}
          deleting={isDeleting}
          onCancel={() => {
            if (!deletingRef.current) {
              setDeleteTarget(null);
            }
          }}
          onConfirm={() => void executeDelete(deleteTarget)}
        />
      )}
    </>
  );
}
