import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { submitChatFeedback } from './chat-api';
import {
  EMPTY_FEEDBACK_DRAFT,
  FEEDBACK_REASON_OPTIONS,
  MAX_FEEDBACK_NOTE_LENGTH,
  buildHelpfulFeedbackInput,
  buildUnhelpfulFeedbackInput,
  describeFeedbackError,
} from './chat-state';
import type {
  ChatFeedbackDraft,
  ChatFeedbackErrorView,
  ChatFeedbackInput,
  ChatFeedbackRecord,
  ChatFeedbackStatus,
  ChatUnhelpfulReason,
} from './chat-types';

export interface ChatFeedbackPanelViewProps {
  idPrefix: string;
  hasMessageId: boolean;
  status: ChatFeedbackStatus;
  draft: ChatFeedbackDraft;
  error?: ChatFeedbackErrorView | undefined;
  onHelpfulClick?: (() => void) | undefined;
  onUnhelpfulClick?: (() => void) | undefined;
  onReasonChange?: ((reason: ChatUnhelpfulReason) => void) | undefined;
  onNoteChange?: ((note: string) => void) | undefined;
  onShareChange?: ((checked: boolean) => void) | undefined;
  onSubmitUnhelpful?: (() => void) | undefined;
  onCancelForm?: (() => void) | undefined;
  onRetryHelpful?: (() => void) | undefined;
  onRecheckConsent?: (() => void) | undefined;
}

function FeedbackEnvelopeMeta({ error }: { error: ChatFeedbackErrorView }) {
  if (!error.code && !error.requestId) {
    return null;
  }
  const metaText = [
    error.code ? `Mã lỗi: ${error.code}` : null,
    error.requestId ? `Mã yêu cầu: ${error.requestId}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return <div className="chat-source-meta">{metaText}</div>;
}

function FeedbackSuccessBanner() {
  return (
    <section className="chat-feedback-success" role="status" aria-live="polite">
      <span className="chat-feedback-success-icon" aria-hidden="true">
        ✓
      </span>
      <div className="chat-feedback-success-copy">
        <div className="chat-feedback-success-title">Đã tiếp nhận phản hồi</div>
        <p className="chat-feedback-success-body">Cảm ơn bạn đã góp ý.</p>
      </div>
    </section>
  );
}

/** Pure presentational renderer covering all 8 Figma states for UC-08 feedback controls. */
export function ChatFeedbackPanelView({
  idPrefix,
  hasMessageId,
  status,
  draft,
  error,
  onHelpfulClick,
  onUnhelpfulClick,
  onReasonChange,
  onNoteChange,
  onShareChange,
  onSubmitUnhelpful,
  onCancelForm,
  onRetryHelpful,
  onRecheckConsent,
}: ChatFeedbackPanelViewProps) {
  const isSubmittingHelpful = status === 'submitting_helpful';
  const isSubmittingUnhelpful = status === 'submitting_unhelpful';
  const isSubmittedHelpful = status === 'submitted_helpful';
  const isSubmittedUnhelpful = status === 'submitted_unhelpful';
  const isFormVisible =
    status === 'form_open' || status === 'submitting_unhelpful' || status === 'error_unhelpful';
  const disabledTitle = !hasMessageId
    ? 'Câu trả lời chưa đồng bộ mã định danh từ máy chủ nên chưa thể gửi đánh giá.'
    : undefined;

  const radioName = `${idPrefix}-reason`;
  const noteInputId = `${idPrefix}-note`;
  const shareInputId = `${idPrefix}-share`;
  const formHeadingId = `${idPrefix}-heading`;

  const showHelpfulButton = !isSubmittedUnhelpful;
  const showUnhelpfulButton = !isSubmittedHelpful;
  const isHelpfulDisabled = !hasMessageId || isSubmittingHelpful || isSubmittingUnhelpful || isSubmittedHelpful;
  const isUnhelpfulDisabled =
    !hasMessageId || isSubmittingHelpful || isSubmittingUnhelpful || isSubmittedUnhelpful;

  const canSubmitForm = Boolean(draft.reason) && !isSubmittingUnhelpful && hasMessageId;
  const submitLabel = isSubmittingUnhelpful
    ? 'Đang gửi...'
    : status === 'error_unhelpful'
      ? 'Gửi lại'
      : 'Gửi phản hồi';

  const privacyText = draft.shareConversation
    ? 'Bạn đồng ý chia sẻ một cặp hỏi–đáp với chuyên gia sau khi lọc thông tin định danh.'
    : 'Chỉ cặp hỏi–đáp này được lọc thông tin định danh trước khi chia sẻ với chuyên gia. Mục này mặc định bỏ chọn.';

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmitForm) {
      return;
    }
    onSubmitUnhelpful?.();
  }

  function handleFormKeyDown(event: React.KeyboardEvent<HTMLFormElement>) {
    if (event.key === 'Escape' && !isSubmittingUnhelpful) {
      event.preventDefault();
      onCancelForm?.();
    }
  }

  const helpfulErrorBody =
    error && status === 'error_helpful'
      ? error.kind === 'retryable' &&
        error.message !== 'Câu trả lời và trạng thái đánh giá trước đó vẫn được giữ.'
        ? `${error.message} Câu trả lời và trạng thái đánh giá trước đó vẫn được giữ.`
        : error.message
      : null;

  const unhelpfulErrorBody =
    error && status === 'error_unhelpful'
      ? error.kind === 'retryable' &&
        error.message !== 'Lý do, ghi chú và lựa chọn đính kèm vẫn được giữ. Bạn có thể gửi lại.'
        ? `${error.message} Lý do, ghi chú và lựa chọn đính kèm vẫn được giữ. Bạn có thể gửi lại.`
        : error.message
      : null;

  return (
    <div className="chat-feedback-block">
      <div className="chat-rating-row" aria-label="Đánh giá câu trả lời">
        {showHelpfulButton && (
          <button
            type="button"
            className={`chat-rating-button${
              isSubmittingHelpful ? ' chat-rating-button-submitting' : ''
            }${isSubmittedHelpful ? ' chat-rating-button-selected' : ''}`}
            disabled={isHelpfulDisabled}
            aria-pressed={isSubmittedHelpful}
            title={disabledTitle}
            onClick={onHelpfulClick}
          >
            {isSubmittingHelpful ? 'Đang gửi...' : 'Hữu ích'}
          </button>
        )}
        {showUnhelpfulButton && (
          <button
            type="button"
            className={`chat-rating-button${
              isFormVisible ? ' chat-rating-button-active' : ''
            }${isSubmittedUnhelpful ? ' chat-rating-button-selected' : ''}`}
            disabled={isUnhelpfulDisabled}
            aria-expanded={isFormVisible}
            aria-pressed={isSubmittedUnhelpful}
            title={disabledTitle}
            onClick={onUnhelpfulClick}
          >
            Chưa hữu ích
          </button>
        )}
      </div>

      {isSubmittingHelpful && (
        <p className="chat-feedback-status-line" role="status" aria-live="polite">
          Đang gửi lựa chọn Hữu ích...
        </p>
      )}

      {(isSubmittedHelpful || isSubmittedUnhelpful) && <FeedbackSuccessBanner />}

      {status === 'error_helpful' && error && (
        <section className="chat-feedback-error" role="alert">
          <div className="chat-feedback-error-title">{error.title}</div>
          {helpfulErrorBody && <p className="chat-feedback-error-body">{helpfulErrorBody}</p>}
          <FeedbackEnvelopeMeta error={error} />
          <div className="chat-feedback-error-actions">
            {error.actionType === 'recheck-consent' ? (
              <button type="button" className="chat-primary-button" onClick={onRecheckConsent}>
                {error.actionLabel || 'Xác nhận điều khoản'}
              </button>
            ) : error.actionHref && error.actionLabel ? (
              <a className="chat-primary-button chat-action-link" href={error.actionHref}>
                {error.actionLabel}
              </a>
            ) : (
              error.canRetry && (
                <button type="button" className="chat-primary-button" onClick={onRetryHelpful}>
                  Thử lại
                </button>
              )
            )}
          </div>
        </section>
      )}

      {isFormVisible && (
        <form
          className="chat-feedback-form"
          aria-labelledby={formHeadingId}
          onSubmit={handleFormSubmit}
          onKeyDown={handleFormKeyDown}
        >
          <div id={formHeadingId} className="chat-feedback-form-title">
            Góp ý về câu trả lời
          </div>

          <fieldset className="chat-feedback-fieldset" disabled={isSubmittingUnhelpful}>
            <legend className="chat-feedback-legend">Lý do</legend>
            <div className="chat-feedback-radio-list">
              {FEEDBACK_REASON_OPTIONS.map((option) => (
                <label key={option.value} className="chat-feedback-radio-item">
                  <input
                    type="radio"
                    name={radioName}
                    value={option.value}
                    checked={draft.reason === option.value}
                    onChange={() => onReasonChange?.(option.value)}
                  />
                  <span>{option.label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="chat-feedback-field">
            <label htmlFor={noteInputId} className="chat-feedback-label">
              Ghi chú (không bắt buộc)
            </label>
            <textarea
              id={noteInputId}
              className="chat-feedback-textarea"
              rows={2}
              placeholder="Nhập ghi chú..."
              maxLength={MAX_FEEDBACK_NOTE_LENGTH}
              value={draft.note}
              disabled={isSubmittingUnhelpful}
              onChange={(event) => onNoteChange?.(event.target.value)}
            />
          </div>

          <div className="chat-feedback-consent-box">
            <label htmlFor={shareInputId} className="chat-feedback-checkbox-row">
              <input
                id={shareInputId}
                type="checkbox"
                checked={draft.shareConversation}
                disabled={isSubmittingUnhelpful}
                onChange={(event) => onShareChange?.(event.target.checked)}
              />
              <span>Đính kèm một cặp hỏi–đáp</span>
            </label>
            <p className="chat-feedback-privacy-note">{privacyText}</p>
          </div>

          {isSubmittingUnhelpful && (
            <p className="chat-feedback-status-line" role="status" aria-live="polite">
              Đang gửi phản hồi...
            </p>
          )}

          {status === 'error_unhelpful' && error && (
            <section className="chat-feedback-error" role="alert">
              <div className="chat-feedback-error-title">{error.title}</div>
              {unhelpfulErrorBody && (
                <p className="chat-feedback-error-body">{unhelpfulErrorBody}</p>
              )}
              <FeedbackEnvelopeMeta error={error} />
            </section>
          )}

          <div className="chat-feedback-actions">
            <button
              type="button"
              className="chat-secondary-button"
              disabled={isSubmittingUnhelpful}
              onClick={onCancelForm}
            >
              Hủy
            </button>
            {status === 'error_unhelpful' && error?.actionType === 'recheck-consent' ? (
              <button type="button" className="chat-primary-button" onClick={onRecheckConsent}>
                {error.actionLabel || 'Xác nhận điều khoản'}
              </button>
            ) : status === 'error_unhelpful' && error?.actionHref && error.actionLabel ? (
              <a className="chat-primary-button chat-action-link" href={error.actionHref}>
                {error.actionLabel}
              </a>
            ) : (
              <button
                type="submit"
                className={`chat-primary-button${
                  isSubmittingUnhelpful ? ' chat-feedback-submit-sending' : ''
                }`}
                disabled={
                  !canSubmitForm || (status === 'error_unhelpful' && error?.canRetry === false)
                }
              >
                {submitLabel}
              </button>
            )}
          </div>
        </form>
      )}
    </div>
  );
}

export interface ChatFeedbackPanelProps {
  messageId?: string | undefined;
  onSubmitFeedback?: (
    messageId: string,
    input: ChatFeedbackInput,
    signal?: AbortSignal,
  ) => Promise<ChatFeedbackRecord>;
  onRecheckConsent?: (() => void) | undefined;
}

/** Stateful inline UC-08 feedback panel attached beneath completed assistant responses. */
export function ChatFeedbackPanel({
  messageId,
  onSubmitFeedback = submitChatFeedback,
  onRecheckConsent,
}: ChatFeedbackPanelProps) {
  const idPrefix = useId();
  const [status, setStatus] = useState<ChatFeedbackStatus>('idle');
  const [draft, setDraft] = useState<ChatFeedbackDraft>(EMPTY_FEEDBACK_DRAFT);
  const [error, setError] = useState<ChatFeedbackErrorView | undefined>(undefined);
  const submittingRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const normalizedMessageId =
    typeof messageId === 'string' && messageId.trim().length > 0 ? messageId.trim() : undefined;

  async function submitFeedback(target: 'helpful' | 'unhelpful', payload: ChatFeedbackInput) {
    if (!normalizedMessageId || submittingRef.current) {
      return;
    }
    submittingRef.current = true;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setError(undefined);
    setStatus(target === 'helpful' ? 'submitting_helpful' : 'submitting_unhelpful');

    try {
      await onSubmitFeedback(normalizedMessageId, payload, controller.signal);
      if (!controller.signal.aborted) {
        setStatus(target === 'helpful' ? 'submitted_helpful' : 'submitted_unhelpful');
      }
    } catch (submitError) {
      if (controller.signal.aborted) {
        return;
      }
      setError(describeFeedbackError(submitError, target));
      setStatus(target === 'helpful' ? 'error_helpful' : 'error_unhelpful');
    } finally {
      submittingRef.current = false;
    }
  }

  function handleHelpfulClick() {
    void submitFeedback('helpful', buildHelpfulFeedbackInput());
  }

  function handleUnhelpfulClick() {
    if (!normalizedMessageId || submittingRef.current) {
      return;
    }
    setError(undefined);
    setStatus('form_open');
  }

  function handleCancelForm() {
    if (submittingRef.current) {
      return;
    }
    setError(undefined);
    setDraft(EMPTY_FEEDBACK_DRAFT);
    setStatus('idle');
  }

  function handleSubmitUnhelpful() {
    const payload = buildUnhelpfulFeedbackInput(draft);
    if (!payload) {
      return;
    }
    void submitFeedback('unhelpful', payload);
  }

  return (
    <ChatFeedbackPanelView
      idPrefix={idPrefix}
      hasMessageId={Boolean(normalizedMessageId)}
      status={status}
      draft={draft}
      error={error}
      onHelpfulClick={handleHelpfulClick}
      onUnhelpfulClick={handleUnhelpfulClick}
      onReasonChange={(reason) => setDraft((prev) => ({ ...prev, reason }))}
      onNoteChange={(note) => setDraft((prev) => ({ ...prev, note }))}
      onShareChange={(shareConversation) => setDraft((prev) => ({ ...prev, shareConversation }))}
      onSubmitUnhelpful={handleSubmitUnhelpful}
      onCancelForm={handleCancelForm}
      onRetryHelpful={handleHelpfulClick}
      onRecheckConsent={onRecheckConsent}
    />
  );
}
