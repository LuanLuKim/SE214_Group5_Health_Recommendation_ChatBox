import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { ReviewDetail, ReviewOutcome, ReviewDecisionResult } from '@health/contracts';
import { reviewDecisionInputSchema } from '@health/contracts';
import { ApiError } from '../../lib/api';
import { sourceHref } from './ArticleDetail';
import { decideEditorialReview, getEditorialReview, type EditorialReviewType } from './review-api';
import { reviewError, reviewLabels, reviewTime } from './review-state';
import { reviewQueueHref } from './review-navigation';
import { M1ReviewDetail } from '../safety/review/ReviewDetail';
import '../safety/review/review.css';

type Detail = ReviewDetail;
type State =
  | { status: 'loading' }
  | { status: 'error'; message: string; retry: boolean }
  | { status: 'ready'; detail: Detail };
const pendingIcon = new URL('./assets/review/pending.svg', import.meta.url).href;
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="review-field">
      <dt>{label}</dt>
      <dd>{children ?? 'Chưa có thông tin'}</dd>
    </div>
  );
}
const goalLabels = {
  SLEEP: 'Giấc ngủ',
  MAINTAIN: 'Duy trì cân nặng',
  GAIN: 'Tăng cân',
  LOSE: 'Giảm cân',
};

export function EditorialReview({
  id,
  subjectType,
  onDecided,
}: {
  id: string;
  subjectType: EditorialReviewType;
  onDecided: (result: ReviewDecisionResult) => void;
}) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [reload, setReload] = useState(0);
  const [decision, setDecision] = useState<ReviewOutcome | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [blocked, setBlocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const writeController = useRef<AbortController | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => () => writeController.current?.abort(), []);
  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading' });
    setDecision(null);
    setError('');
    setBlocked(false);
    setNote('');
    void getEditorialReview(id, subjectType, controller.signal)
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        if (
          data.subjectType !== subjectType ||
          data.item.subjectType !== subjectType ||
          data.item.id !== id ||
          data.content.id !== id ||
          data.item.reviewStatus !== 'PENDING_REVIEW' ||
          !/^[a-f0-9]{64}$/.test(data.item.version)
        )
          throw new Error('Invalid review detail');
        setState({ status: 'ready', detail: data });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        const status = err instanceof ApiError ? err.status : 0;
        setState({
          status: 'error',
          message:
            status === 404
              ? 'Mục không tồn tại hoặc không còn chờ duyệt. Vui lòng về hàng đợi.'
              : reviewError(err),
          retry: ![401, 403, 404].includes(status),
        });
      });
    return () => controller.abort();
  }, [id, subjectType, reload]);
  useEffect(() => {
    heading.current?.focus();
  }, [state.status]);
  async function submit() {
    if (state.status !== 'ready' || !decision || sending.current || blocked) return;
    const parsed = reviewDecisionInputSchema.safeParse({
      subjectType,
      decision,
      version: state.detail.item.version,
      note,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Ghi chú không hợp lệ.');
      noteRef.current?.focus();
      return;
    }
    sending.current = true;
    setBusy(true);
    setError('');
    const controller = new AbortController();
    writeController.current = controller;
    try {
      const { data } = await decideEditorialReview(
        id,
        { ...parsed.data, subjectType },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      if (
        data.reviewStatus !== decision ||
        data.event.subjectId !== id ||
        data.event.subjectType !== subjectType ||
        data.event.decision !== decision ||
        data.event.subjectVersion !== state.detail.item.version
      )
        throw new Error('Unconfirmed decision');
      onDecided(data);
    } catch (err) {
      if (controller.signal.aborted) return;
      const status = err instanceof ApiError ? err.status : 0;
      if (status === 409 || status === 404) {
        setBlocked(true);
        setError('Nội dung đã thay đổi hoặc đã được xử lý. Tải lại chi tiết trước khi quyết định.');
      } else if (status === 401 || status === 403) {
        setBlocked(true);
        setError(reviewError(err));
      } else if (status === 400 || status === 413 || status === 429) {
        setError(
          status === 413
            ? 'Ghi chú vượt giới hạn yêu cầu. Vui lòng rút ngắn.'
            : status === 429
              ? 'Bạn gửi quá nhiều yêu cầu. Vui lòng chờ rồi thử lại.'
              : err instanceof ApiError
                ? err.message
                : 'Quyết định không hợp lệ.',
        );
      } else {
        setBlocked(true);
        setError(
          'Chưa xác nhận được kết quả lưu. Tải lại chi tiết hoặc về hàng đợi để kiểm tra trước khi gửi quyết định mới.',
        );
      }
    } finally {
      sending.current = false;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  return (
    <section className="review-detail" aria-label="Chi tiết duyệt nội dung">
      <a href={reviewQueueHref}>← Về hàng đợi</a>
      {state.status === 'loading' ? (
        <p role="status">Đang tải chi tiết…</p>
      ) : state.status === 'error' ? (
        <div className="review-notice" role="alert">
          <h2 ref={heading} tabIndex={-1}>
            Không thể mở chi tiết
          </h2>
          <p>{state.message}</p>
          {state.retry && <button onClick={() => setReload((value) => value + 1)}>Thử lại</button>}
        </div>
      ) : (
        <>
          {state.detail.subjectType === 'RULE' || state.detail.subjectType === 'CHUNK' ? (
            <div className="m1-review">
              <h2 ref={heading} tabIndex={-1} className="sr-only">
                Chi tiết {reviewLabels[subjectType]}
              </h2>
              <M1ReviewDetail detail={state.detail} />
            </div>
          ) : (
            <>
              <div className="review-detail-heading">
                <h2 ref={heading} tabIndex={-1}>
                  {state.detail.content.title}
                </h2>
                <span className="review-pending">
                  <img src={pendingIcon} alt="" />
                  Chờ duyệt
                </span>
              </div>
              <div className="review-detail-columns">
                <dl className="review-card">
                  <Field label="Loại nội dung">{reviewLabels[subjectType]}</Field>
                  {state.detail.subjectType === 'ARTICLE' ? (
                    <>
                      <Field label="Chủ đề">{state.detail.content.topic}</Field>
                      <Field label="Nội dung bài viết">
                        <div className="review-text">{state.detail.content.content}</div>
                      </Field>
                    </>
                  ) : (
                    <>
                      <Field label="Mục tiêu">{goalLabels[state.detail.content.goal]}</Field>
                      <Field label="Tóm tắt">{state.detail.content.summary}</Field>
                      <Field label="Thời lượng">
                        {state.detail.content.durationDays == null
                          ? 'Chưa có thông tin'
                          : `${state.detail.content.durationDays} ngày`}
                      </Field>
                      <Field label="Mẫu hoạt động">
                        <ol>
                          {state.detail.content.activities.map((activity, index) => (
                            <li key={index}>
                              {activity ? (
                                <>
                                  <strong>{activity.title}</strong>
                                  {activity.description && <p>{activity.description}</p>}
                                </>
                              ) : (
                                'Hoạt động không hợp lệ, cần trả lại chỉnh sửa.'
                              )}
                            </li>
                          ))}
                        </ol>
                      </Field>
                      <Field label="Đối tượng áp dụng">{state.detail.content.applicability}</Field>
                      <Field label="Đối tượng không phù hợp">
                        {state.detail.content.notSuitableFor.join(', ') || 'Không có thông tin'}
                      </Field>
                      <Field label="Dị nguyên loại trừ">
                        {state.detail.content.excludedAllergens.join(', ') || 'Không có thông tin'}
                      </Field>
                      <Field label="Yêu cầu hồ sơ">
                        {state.detail.content.requiresProfile ? 'Có' : 'Không'}
                      </Field>
                      <Field label="Lưu ý">{state.detail.content.advisory}</Field>
                    </>
                  )}
                </dl>
                <dl className="review-card">
                  <Field label="Người gửi">{state.detail.item.submittedBy}</Field>
                  <Field label="Nguồn">{state.detail.content.sourceName}</Field>
                  <Field label="Liên kết nguồn">
                    {sourceHref(state.detail.content.sourceUrl) ? (
                      <a
                        href={sourceHref(state.detail.content.sourceUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {state.detail.content.sourceUrl}
                      </a>
                    ) : (
                      state.detail.content.sourceUrl || 'Chưa có thông tin'
                    )}
                  </Field>
                  <Field label="Ngày cập nhật nguồn">
                    {reviewTime(state.detail.content.sourceUpdatedAt)}
                  </Field>
                  <Field label="Ngày xác minh">{reviewTime(state.detail.content.verifiedAt)}</Field>
                  <Field label="Ghi chú bản quyền">
                    {state.detail.content.copyrightNotes || 'Không có thông tin'}
                  </Field>
                  <Field label="Thời gian gửi">{reviewTime(state.detail.item.submittedAt)}</Field>
                  <Field label="Cập nhật nội dung">{reviewTime(state.detail.item.updatedAt)}</Field>
                </dl>
              </div>
            </>
          )}
          {error && (
            <div className="review-notice" role="alert">
              <p>{error}</p>
              {blocked && (
                <button disabled={busy} onClick={() => setReload((value) => value + 1)}>
                  Tải lại chi tiết
                </button>
              )}
            </div>
          )}
          {!decision ? (
            <div className="review-decision-actions">
              <button
                className="review-primary"
                disabled={busy || blocked}
                onClick={() => setDecision('APPROVED')}
              >
                Phê duyệt
              </button>
              <button
                disabled={busy || blocked}
                onClick={() => {
                  setDecision('RETURNED');
                  requestAnimationFrame(() => noteRef.current?.focus());
                }}
              >
                Trả lại chỉnh sửa
              </button>
            </div>
          ) : (
            <form
              className="review-card review-decision-form"
              onSubmit={(event) => {
                event.preventDefault();
                void submit();
              }}
              aria-label="Xác nhận quyết định duyệt"
            >
              <h3>{decision === 'APPROVED' ? 'Xác nhận phê duyệt' : 'Trả lại chỉnh sửa'}</h3>
              <label htmlFor="review-note">
                {decision === 'RETURNED' ? 'Lý do trả lại (bắt buộc)' : 'Ghi chú (không bắt buộc)'}
              </label>
              <textarea
                id="review-note"
                ref={noteRef}
                value={note}
                disabled={busy || blocked}
                maxLength={3000}
                onChange={(event) => setNote(event.target.value)}
                aria-describedby="review-note-limit"
              />
              <small id="review-note-limit">Tối đa 3000 ký tự.</small>
              <div className="review-decision-actions">
                <button type="submit" className="review-primary" disabled={busy || blocked}>
                  {busy
                    ? 'Đang lưu…'
                    : decision === 'APPROVED'
                      ? 'Xác nhận phê duyệt'
                      : 'Xác nhận trả lại'}
                </button>
                <button
                  type="button"
                  disabled={busy || blocked}
                  onClick={() => {
                    setDecision(null);
                    setNote('');
                    setError('');
                  }}
                >
                  Hủy
                </button>
              </div>
            </form>
          )}
        </>
      )}
    </section>
  );
}
