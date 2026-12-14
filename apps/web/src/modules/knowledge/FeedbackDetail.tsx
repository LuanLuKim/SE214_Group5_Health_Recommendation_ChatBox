import { useEffect, useRef, useState } from 'react';
import {
  feedbackResolutionInputSchema,
  reviewFeedbackSchema,
  type ReviewFeedback,
  type FeedbackResolutionResult,
} from '@health/contracts';
import { ApiError } from '../../lib/api';
import { resolveReviewFeedback } from './feedback-api';
import { feedbackReadError } from './feedback-state';
import { reviewTime } from './review-state';

export function FeedbackDetail({
  feedback,
  onBack,
  onResolved,
}: {
  feedback: ReviewFeedback;
  onBack: () => void;
  onResolved: () => void;
}) {
  const [result, setResult] = useState<FeedbackResolutionResult | null>(null);
  const item = result?.feedback ?? feedback;
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const lock = useRef(false);
  const controller = useRef<AbortController | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    heading.current?.focus();
    return () => controller.current?.abort();
  }, []);
  async function submit() {
    if (lock.current || blocked || item.status !== 'OPEN') return;
    const parsed = feedbackResolutionInputSchema.safeParse({ status: 'RESOLVED', note });
    if (!parsed.success) {
      setError(
        'Cần ghi nguyên nhân và hướng xử lý, tối đa 3000 ký tự, không chứa ký tự không hợp lệ.',
      );
      noteRef.current?.focus();
      return;
    }
    lock.current = true;
    setBusy(true);
    setError('');
    const request = new AbortController();
    controller.current = request;
    try {
      const { data } = await resolveReviewFeedback(item.id, parsed.data, request.signal);
      if (request.signal.aborted) return;
      const snapshot = reviewFeedbackSchema.parse(data.feedback);
      if (
        snapshot.id !== item.id ||
        snapshot.status !== 'RESOLVED' ||
        data.event.subjectId !== item.id ||
        data.event.subjectType !== 'FEEDBACK' ||
        data.event.decision !== 'RESOLVED' ||
        typeof data.event.note !== 'string'
      )
        throw new Error('Unconfirmed feedback resolution');
      setResult({ feedback: snapshot, event: data.event });
      setNote('');
      onResolved();
    } catch (err) {
      if (request.signal.aborted) return;
      const status = err instanceof ApiError ? err.status : 0;
      if ([404, 409].includes(status)) {
        setBlocked(true);
        setError(
          'Phản hồi không còn tồn tại hoặc đã được xử lý. Về danh sách và tải lại trước khi thao tác.',
        );
      } else if ([401, 403].includes(status)) {
        setBlocked(true);
        setError(feedbackReadError(err));
      } else if ([400, 413, 429].includes(status))
        setError(
          status === 400 && err instanceof ApiError
            ? err.message
            : status === 413
              ? 'Ghi chú vượt giới hạn yêu cầu. Vui lòng rút ngắn.'
              : 'Bạn gửi quá nhiều yêu cầu. Vui lòng chờ rồi thử lại.',
        );
      else {
        setBlocked(true);
        setError(
          'Chưa xác nhận được kết quả lưu. Về danh sách và tải lại để kiểm tra trước khi gửi mới.',
        );
      }
    } finally {
      lock.current = false;
      if (!request.signal.aborted) setBusy(false);
    }
  }
  return (
    <section className="review-detail" aria-label="Chi tiết phản hồi AI">
      <button className="feedback-back" type="button" onClick={onBack} disabled={busy}>
        ← Về danh sách phản hồi
      </button>
      <div className="review-detail-heading">
        <h2 ref={heading} tabIndex={-1}>
          Chi tiết phản hồi
        </h2>
        <span>{item.status === 'OPEN' ? 'Chưa xử lý' : 'Đã xử lý'}</span>
      </div>
      {result && (
        <p className="review-notice" role="status">
          Đã ghi nhận xử lý phản hồi.
        </p>
      )}
      <div className="review-detail-columns">
        <dl className="review-card">
          <div className="review-field">
            <dt>Lý do người gửi</dt>
            <dd>{item.reason}</dd>
          </div>
          <div className="review-field">
            <dt>Thời điểm gửi</dt>
            <dd>{reviewTime(item.createdAt)}</dd>
          </div>
          <div className="review-field">
            <dt>Ghi chú người gửi đã ẩn danh</dt>
            <dd>{item.note || 'Không có ghi chú'}</dd>
          </div>
          {item.resolvedAt && (
            <div className="review-field">
              <dt>Thời điểm xử lý</dt>
              <dd>{reviewTime(item.resolvedAt)}</dd>
            </div>
          )}
        </dl>
        <div className="review-card">
          <h3>Cặp hỏi–đáp đã ẩn danh</h3>
          {item.sharedQuestion !== null && item.sharedAnswer !== null ? (
            <>
              <p>Người gửi đã đồng ý chia sẻ cặp hỏi–đáp này.</p>
              <dl>
                <div className="review-field">
                  <dt>Câu hỏi</dt>
                  <dd>{item.sharedQuestion}</dd>
                </div>
                <div className="review-field">
                  <dt>Câu trả lời</dt>
                  <dd>{item.sharedAnswer}</dd>
                </div>
              </dl>
            </>
          ) : (
            <p>Không có cặp hỏi–đáp được chia sẻ.</p>
          )}
        </div>
      </div>
      {error && (
        <div className="review-notice" role="alert">
          <p>{error}</p>
          {blocked && (
            <button type="button" onClick={onBack}>
              Về danh sách và tải lại
            </button>
          )}
        </div>
      )}
      {item.status === 'OPEN' ? (
        <form
          className="review-card review-decision-form"
          aria-label="Ghi nhận xử lý phản hồi"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <label htmlFor="feedback-action-note">Ghi chú hành động (bắt buộc)</label>
          <textarea
            id="feedback-action-note"
            ref={noteRef}
            value={note}
            disabled={busy || blocked}
            maxLength={3000}
            aria-describedby="feedback-action-help"
            onChange={(event) => setNote(event.target.value)}
          />
          <small id="feedback-action-help">
            Mô tả nguyên nhân và hướng xử lý. Tối đa 3000 ký tự.
          </small>
          <button type="submit" className="review-primary" disabled={busy || blocked}>
            {busy ? 'Đang lưu…' : 'Đánh dấu đã xử lý'}
          </button>
        </form>
      ) : (
        result && (
          <dl className="review-card">
            <div className="review-field">
              <dt>Ghi chú hành động đã lưu</dt>
              <dd>{result.event.note}</dd>
            </div>
          </dl>
        )
      )}
    </section>
  );
}
