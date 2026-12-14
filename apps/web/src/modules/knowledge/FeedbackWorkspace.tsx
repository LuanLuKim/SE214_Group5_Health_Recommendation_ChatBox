import { useEffect, useState } from 'react';
import {
  reviewFeedbackSchema,
  type ReviewFeedback,
  type ReviewFeedbackQuery,
} from '@health/contracts';
import { ApiError } from '../../lib/api';
import { getReviewFeedback } from './feedback-api';
import {
  defaultFeedbackFilters,
  feedbackQuery,
  feedbackReadError,
  type FeedbackFilters,
} from './feedback-state';
import { FeedbackDetail } from './FeedbackDetail';
import { reviewTime } from './review-state';

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string; denied: boolean }
  | { status: 'ready'; items: ReviewFeedback[]; total: number; totalPages: number };
export function FeedbackWorkspace() {
  const [filters, setFilters] = useState<FeedbackFilters>({ ...defaultFeedbackFilters });
  const [query, setQuery] = useState<ReviewFeedbackQuery>({ status: 'OPEN' });
  const [offset, setOffset] = useState(0),
    [retry, setRetry] = useState(0);
  const [state, setState] = useState<State>({ status: 'loading' });
  const [filterError, setFilterError] = useState('');
  const [selected, setSelected] = useState<ReviewFeedback | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading' });
    void getReviewFeedback({ ...query, limit: 20, offset }, controller.signal)
      .then(({ data, meta }) => {
        if (controller.signal.aborted) return;
        // Reject unexpected identity fields rather than rendering arbitrary response data.
        const items = reviewFeedbackSchema.array().parse(data);
        if (
          meta?.status !== 'DATABASE_RESULTS' ||
          !Number.isSafeInteger(meta.total) ||
          !Number.isSafeInteger(meta.totalPages) ||
          meta.total! < 0 ||
          meta.totalPages! < 0
        )
          throw new Error('Invalid feedback metadata');
        if (offset > 0 && offset >= meta.total!) {
          setOffset(Math.max(0, (Math.ceil(meta.total! / 20) - 1) * 20));
          return;
        }
        setState({ status: 'ready', items, total: meta.total!, totalPages: meta.totalPages! });
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted)
          setState({
            status: 'error',
            message: feedbackReadError(err),
            denied: err instanceof ApiError && [401, 403].includes(err.status),
          });
      });
    return () => controller.abort();
  }, [query, offset, retry]);
  function refresh() {
    setState({ status: 'loading' });
    setRetry((value) => value + 1);
  }
  function reset() {
    setFilters({ ...defaultFeedbackFilters });
    setQuery({ status: 'OPEN' });
    setOffset(0);
    setFilterError('');
  }
  if (selected)
    return (
      <FeedbackDetail
        key={selected.id}
        feedback={selected}
        onBack={() => {
          setSelected(null);
          refresh();
          document.getElementById('main-content')?.focus();
        }}
        onResolved={refresh}
      />
    );
  return (
    <section className="feedback-workspace" aria-label="Phản hồi AI ẩn danh">
      <form
        className="review-card feedback-filters"
        onSubmit={(event) => {
          event.preventDefault();
          try {
            const next = feedbackQuery(filters);
            setQuery(next);
            setOffset(0);
            setFilterError('');
          } catch (err) {
            setFilterError(err instanceof Error ? err.message : 'Bộ lọc không hợp lệ.');
          }
        }}
      >
        <div className="feedback-filter-grid">
          <label>
            Lý do
            <input
              maxLength={200}
              value={filters.reason}
              placeholder="Tất cả lý do"
              onChange={(event) =>
                setFilters((value) => ({ ...value, reason: event.target.value }))
              }
            />
          </label>
          <label>
            Trạng thái
            <select
              aria-label="Trạng thái"
              value={filters.status}
              onChange={(event) =>
                setFilters((value) => ({
                  ...value,
                  status: event.target.value as FeedbackFilters['status'],
                }))
              }
            >
              <option value="OPEN">Chưa xử lý</option>
              <option value="RESOLVED">Đã xử lý</option>
            </select>
          </label>
          <label>
            Từ thời điểm (bao gồm)
            <input
              type="datetime-local"
              min="0001-01-01T00:00"
              max="9999-12-31T23:59"
              value={filters.from}
              onChange={(event) => setFilters((value) => ({ ...value, from: event.target.value }))}
            />
          </label>
          <label>
            Đến thời điểm (không bao gồm)
            <input
              type="datetime-local"
              min="0001-01-01T00:00"
              max="9999-12-31T23:59"
              value={filters.to}
              onChange={(event) => setFilters((value) => ({ ...value, to: event.target.value }))}
            />
          </label>
        </div>
        <small>Lý do khớp toàn bộ văn bản. Thời điểm theo giờ địa phương của trình duyệt.</small>
        <div className="review-decision-actions">
          <button className="review-primary" type="submit">
            Áp dụng bộ lọc
          </button>
          <button type="button" onClick={reset}>
            Đặt lại
          </button>
          <button type="button" onClick={refresh}>
            Làm mới
          </button>
        </div>
        {filterError && <p role="alert">{filterError}</p>}
      </form>
      {state.status === 'loading' ? (
        <p role="status">Đang tải phản hồi…</p>
      ) : state.status === 'error' ? (
        <div className="review-notice" role="alert">
          <p>{state.message}</p>
          {!state.denied && <button onClick={refresh}>Thử lại</button>}
        </div>
      ) : (
        <>
          <p role="status">{state.total} phản hồi</p>
          {!state.items.length ? (
            <div className="review-notice">
              <h2>Không có phản hồi phù hợp</h2>
            </div>
          ) : (
            <div className="review-table-scroll">
              <table className="review-table">
                <caption className="sr-only">Phản hồi AI ẩn danh</caption>
                <thead>
                  <tr>
                    {['Lý do', 'Thời gian gửi', 'Đính kèm', 'Trạng thái', 'Thao tác'].map(
                      (label) => (
                        <th key={label} scope="col">
                          {label}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {state.items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <strong>{item.reason}</strong>
                      </td>
                      <td>{reviewTime(item.createdAt)}</td>
                      <td>
                        {item.sharedQuestion !== null && item.sharedAnswer !== null
                          ? 'Có cặp hỏi–đáp đã ẩn danh'
                          : 'Không đính kèm'}
                      </td>
                      <td>{item.status === 'OPEN' ? 'Chưa xử lý' : 'Đã xử lý'}</td>
                      <td>
                        <button type="button" onClick={() => setSelected(item)}>
                          Xem chi tiết →
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {state.totalPages > 0 && (
            <nav className="review-pagination" aria-label="Phân trang phản hồi">
              <button
                disabled={offset === 0}
                onClick={() => setOffset((value) => Math.max(0, value - 20))}
              >
                Trang trước
              </button>
              <span>
                Trang {Math.floor(offset / 20) + 1} / {state.totalPages}
              </span>
              <button
                disabled={offset + 20 >= state.total}
                onClick={() => setOffset((value) => value + 20)}
              >
                Trang sau
              </button>
            </nav>
          )}
        </>
      )}
    </section>
  );
}
