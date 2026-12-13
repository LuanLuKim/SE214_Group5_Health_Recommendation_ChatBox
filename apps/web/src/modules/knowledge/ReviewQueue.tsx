import { useEffect, useState } from 'react';
import type { ReviewContentType } from '@health/contracts';
import { ApiError } from '../../lib/api';
import { getReviewQueue } from './review-api';
import { reviewError, reviewLabels, reviewTime, type QueueState } from './review-state';
import './review.css';
import { EditorialReview } from './EditorialReview';
import { editorialReviewHref, editorialReviewRoute, reviewQueueHref } from './review-navigation';
import { FeedbackWorkspace } from './FeedbackWorkspace';
import { AgentCheckWorkspace } from './AgentCheckWorkspace';
type ReviewTab = 'queue' | 'feedback' | 'agent-checks';
function currentTab(): ReviewTab {
  const value = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('tab');
  return value === 'feedback' || value === 'agent-checks' ? value : 'queue';
}

function ReviewTabs({ active = 'queue' }: { active?: ReviewTab }) {
  return (
    <div className="review-tabs" aria-label="Chức năng quản trị nội dung">
      {active !== 'queue' ? (
        <a href={reviewQueueHref}>Hàng đợi duyệt</a>
      ) : (
        <span aria-current="page">Hàng đợi duyệt</span>
      )}
      {active === 'agent-checks' ? (
        <span aria-current="page">Kiểm định agent</span>
      ) : (
        <a href={`${reviewQueueHref}?tab=agent-checks`}>Kiểm định agent</a>
      )}
      {active === 'feedback' ? (
        <span aria-current="page">Phản hồi AI</span>
      ) : (
        <a href={`${reviewQueueHref}?tab=feedback`}>Phản hồi AI</a>
      )}
    </div>
  );
}

export function ReviewQueue() {
  const [subjectType, setSubjectType] = useState<ReviewContentType | ''>('');
  const [offset, setOffset] = useState(0);
  const [retry, setRetry] = useState(0);
  const [route, setRoute] = useState(() => editorialReviewRoute(window.location.hash));
  const [tab, setTab] = useState<ReviewTab>(currentTab);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    const navigate = () => {
      setRoute(editorialReviewRoute(window.location.hash));
      setTab(currentTab());
      setNotice('');
      setRetry((value) => value + 1);
      document.getElementById('main-content')?.focus();
    };
    window.addEventListener('hashchange', navigate);
    return () => window.removeEventListener('hashchange', navigate);
  }, []);
  const [state, setState] = useState<QueueState>({ status: 'loading' });
  const limit = 20;
  useEffect(() => {
    if (route || tab !== 'queue') return;
    const controller = new AbortController();
    setState({ status: 'loading' });
    void getReviewQueue(
      { ...(subjectType ? { subjectType } : {}), limit, offset },
      controller.signal,
    )
      .then(({ data, meta }) => {
        if (controller.signal.aborted) return;
        if (
          !Array.isArray(data) ||
          meta?.status !== 'DATABASE_RESULTS' ||
          !Number.isSafeInteger(meta.total) ||
          !Number.isSafeInteger(meta.totalPages) ||
          meta.total! < 0 ||
          meta.totalPages! < 0
        )
          throw new Error('Invalid queue response');
        // A queue may shrink while another reviewer processes its last page.
        if (offset > 0 && offset >= meta.total!) {
          setOffset(Math.max(0, (Math.ceil(meta.total! / limit) - 1) * limit));
          return;
        }
        setState({
          status: 'ready',
          items: data,
          total: meta.total!,
          totalPages: meta.totalPages!,
        });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          setState({
            status: 'error',
            message: reviewError(error),
            denied: error instanceof ApiError && (error.status === 401 || error.status === 403),
          });
      });
    return () => controller.abort();
  }, [subjectType, offset, retry, route, tab]);
  if (tab === 'agent-checks')
    return (
      <div className="review-queue">
        <ReviewTabs active={tab} />
        <AgentCheckWorkspace />
      </div>
    );
  if (tab === 'feedback')
    return (
      <div className="review-queue">
        <ReviewTabs active={tab} />
        <FeedbackWorkspace />
      </div>
    );
  if (route)
    return (
      <div className="review-queue">
        <ReviewTabs />
        <EditorialReview
          key={`${route.subjectType}:${route.id}`}
          {...route}
          onDecided={(result) => {
            window.history.replaceState(null, '', reviewQueueHref);
            setRoute(null);
            setNotice(
              result.reviewStatus === 'APPROVED'
                ? 'Đã phê duyệt nội dung.'
                : 'Đã trả lại nội dung để chỉnh sửa.',
            );
            setState({ status: 'loading' });
            setRetry((value) => value + 1);
            document.getElementById('main-content')?.focus();
          }}
        />
      </div>
    );
  return (
    <section className="review-queue" aria-label="Hàng đợi duyệt">
      <ReviewTabs />
      {notice && (
        <p className="review-notice" role="status">
          {notice}
        </p>
      )}
      <div className="review-filters">
        <label>
          Loại nội dung{' '}
          <select
            value={subjectType}
            onChange={(event) => {
              setSubjectType(event.target.value as ReviewContentType | '');
              setOffset(0);
              setState({ status: 'loading' });
            }}
          >
            <option value="">Tất cả loại</option>
            {Object.entries(reviewLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={() => {
            setState({ status: 'loading' });
            setRetry((value) => value + 1);
          }}
        >
          Làm mới
        </button>
      </div>
      {state.status === 'loading' ? (
        <div className="review-notice" role="status">
          <h2>Đang tải hàng đợi…</h2>
          <p>Vui lòng chờ trong giây lát.</p>
        </div>
      ) : state.status === 'error' ? (
        <div className="review-notice" role="alert">
          <h2>Không thể mở hàng đợi</h2>
          <p>{state.message}</p>
          {!state.denied && (
            <button
              onClick={() => {
                setState({ status: 'loading' });
                setRetry((value) => value + 1);
              }}
            >
              Thử lại
            </button>
          )}
          {state.denied && <a href="#login">Đăng nhập bằng tài khoản có quyền</a>}
        </div>
      ) : (
        <>
          <p className="review-count" role="status">
            {state.total} mục chờ duyệt
          </p>
          {state.items.length === 0 ? (
            <div className="review-notice">
              <h2>Không có nội dung chờ duyệt</h2>
              <p>
                {subjectType
                  ? 'Chưa có mục phù hợp với loại đã chọn.'
                  : 'Hàng đợi hiện đang trống.'}
              </p>
            </div>
          ) : (
            <div className="review-table-scroll">
              <table className="review-table">
                <caption className="sr-only">Danh sách nội dung chờ duyệt</caption>
                <thead>
                  <tr>
                    {[
                      'Nội dung / Loại',
                      'Người soạn',
                      'Nguồn',
                      'Thời gian gửi',
                      'Trạng thái',
                      'Thao tác',
                    ].map((label) => (
                      <th key={label} scope="col">
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {state.items.map((item) => (
                    <tr key={`${item.subjectType}:${item.id}`}>
                      <td>
                        <strong>{item.title}</strong>
                        <small>{reviewLabels[item.subjectType]}</small>
                        {item.isSynthetic && <small>Dữ liệu tổng hợp</small>}
                      </td>
                      <td>{item.submittedBy ?? 'Chưa có thông tin'}</td>
                      <td>{item.sourceName || 'Chưa có thông tin'}</td>
                      <td>
                        {reviewTime(item.submittedAt)}
                        {!item.submittedAt && <small>Cập nhật: {reviewTime(item.updatedAt)}</small>}
                      </td>
                      <td>Chờ duyệt</td>
                      <td>
                        {item.subjectType === 'ARTICLE' || item.subjectType === 'TEMPLATE' ? (
                          <a href={editorialReviewHref(item.id, item.subjectType)}>Mở chi tiết →</a>
                        ) : (
                          <button
                            disabled
                            title="Chi tiết và quyết định duyệt được bổ sung ở phase sau"
                          >
                            Mở chi tiết →
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {state.totalPages > 0 && (
            <nav className="review-pagination" aria-label="Phân trang hàng đợi">
              <button
                disabled={offset === 0}
                onClick={() => {
                  setState({ status: 'loading' });
                  setOffset((value) => Math.max(0, value - limit));
                }}
              >
                Trang trước
              </button>
              <span>
                Trang {Math.floor(offset / limit) + 1} / {state.totalPages}
              </span>
              <button
                disabled={offset + limit >= state.total}
                onClick={() => {
                  setState({ status: 'loading' });
                  setOffset((value) => value + limit);
                }}
              >
                Trang sau
              </button>
            </nav>
          )}
        </>
      )}
      <aside className="review-notice review-m1">
        <strong>Quy tắc cảnh báo và tài liệu M7</strong>
        <p>Các mục chờ duyệt được hiển thị trong cùng hàng đợi.</p>
        <button
          onClick={() => {
            setSubjectType('CHUNK');
            setOffset(0);
          }}
        >
          Mở tài liệu M7 →
        </button>
      </aside>
    </section>
  );
}
