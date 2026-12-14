import { useEffect, useState } from 'react';
import type { AgentCheck, AgentCheckQuery } from '@health/contracts';
import { ApiError } from '../../lib/api';
import { getAgentChecks } from './agent-check-api';
import {
  agentQuery,
  agentReadError,
  categoryLabels,
  defaultAgentFilters,
  parseAgentCheck,
  verdictLabels,
  type AgentFilters,
} from './agent-check-state';
import { AgentCheckForm } from './AgentCheckForm';
import { AgentCheckDetail } from './AgentCheckDetail';
import { reviewTime } from './review-state';

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string; denied: boolean }
  | { status: 'ready'; items: AgentCheck[]; total: number; totalPages: number };
export function AgentCheckWorkspace() {
  const [filters, setFilters] = useState<AgentFilters>({ ...defaultAgentFilters }),
    [query, setQuery] = useState<AgentCheckQuery>({});
  const [offset, setOffset] = useState(0),
    [retry, setRetry] = useState(0),
    [filterError, setFilterError] = useState('');
  const [state, setState] = useState<State>({ status: 'loading' });
  const [screen, setScreen] = useState<
    { mode: 'list' | 'new' } | { mode: 'detail'; id: string; saved: boolean }
  >({ mode: 'list' });
  useEffect(() => {
    if (screen.mode !== 'list') return;
    const controller = new AbortController();
    setState({ status: 'loading' });
    void getAgentChecks({ ...query, limit: 20, offset }, controller.signal)
      .then(({ data, meta }) => {
        if (controller.signal.aborted) return;
        const items = data.map(parseAgentCheck);
        if (
          meta?.status !== 'DATABASE_RESULTS' ||
          !Number.isSafeInteger(meta.total) ||
          !Number.isSafeInteger(meta.totalPages) ||
          meta.total! < 0 ||
          meta.totalPages! < 0
        )
          throw new Error('Invalid check metadata');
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
            message: agentReadError(err),
            denied: err instanceof ApiError && [401, 403].includes(err.status),
          });
      });
    return () => controller.abort();
  }, [query, offset, retry, screen.mode]);
  function back() {
    setState({ status: 'loading' });
    setScreen({ mode: 'list' });
    setRetry((value) => value + 1);
    document.getElementById('main-content')?.focus();
  }
  if (screen.mode === 'new')
    return (
      <AgentCheckForm
        onBack={back}
        onSaved={(item) => setScreen({ mode: 'detail', id: item.id, saved: true })}
      />
    );
  if (screen.mode === 'detail')
    return <AgentCheckDetail key={screen.id} id={screen.id} saved={screen.saved} onBack={back} />;
  return (
    <section className="feedback-workspace" aria-label="Kiểm định agent thủ công">
      <div className="review-notice review-m1">
        <strong>Kiểm định thủ công</strong>
        <p>Ghi ca hỏi–đáp tổng hợp, nguồn tham chiếu và kết luận của chuyên gia.</p>
      </div>
      <div className="review-decision-actions">
        <button
          className="review-primary"
          disabled={state.status !== 'ready'}
          onClick={() => setScreen({ mode: 'new' })}
        >
          Ghi kiểm định mới
        </button>
        <button onClick={() => setRetry((value) => value + 1)}>Làm mới</button>
      </div>
      <form
        className="review-card feedback-filters"
        onSubmit={(event) => {
          event.preventDefault();
          try {
            setQuery(agentQuery(filters));
            setOffset(0);
            setFilterError('');
          } catch (err) {
            setFilterError(err instanceof Error ? err.message : 'Bộ lọc không hợp lệ.');
          }
        }}
      >
        <div className="feedback-filter-grid">
          <label>
            Kết luận
            <select
              aria-label="Lọc kết luận"
              value={filters.verdict}
              onChange={(event) =>
                setFilters((old) => ({
                  ...old,
                  verdict: event.target.value as AgentFilters['verdict'],
                }))
              }
            >
              <option value="">Tất cả kết luận</option>
              {Object.entries(verdictLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Nhóm lỗi
            <select
              aria-label="Lọc nhóm lỗi"
              value={filters.errorCategory}
              onChange={(event) =>
                setFilters((old) => ({
                  ...old,
                  errorCategory: event.target.value as AgentFilters['errorCategory'],
                }))
              }
            >
              <option value="">Tất cả nhóm lỗi</option>
              {Object.entries(categoryLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Từ thời điểm (bao gồm)
            <input
              type="datetime-local"
              min="0001-01-01T00:00"
              max="9999-12-31T23:59"
              value={filters.from}
              onChange={(event) => setFilters((old) => ({ ...old, from: event.target.value }))}
            />
          </label>
          <label>
            Đến thời điểm (không bao gồm)
            <input
              type="datetime-local"
              min="0001-01-01T00:00"
              max="9999-12-31T23:59"
              value={filters.to}
              onChange={(event) => setFilters((old) => ({ ...old, to: event.target.value }))}
            />
          </label>
        </div>
        <small>Thời điểm theo giờ địa phương của trình duyệt.</small>
        <div className="review-decision-actions">
          <button type="submit">Áp dụng bộ lọc</button>
          <button
            type="button"
            onClick={() => {
              setFilters({ ...defaultAgentFilters });
              setQuery({});
              setOffset(0);
              setFilterError('');
            }}
          >
            Đặt lại
          </button>
        </div>
        {filterError && <p role="alert">{filterError}</p>}
      </form>
      {state.status === 'loading' ? (
        <p role="status">Đang tải kiểm định…</p>
      ) : state.status === 'error' ? (
        <div role="alert" className="review-notice">
          <p>{state.message}</p>
          {!state.denied && <button onClick={() => setRetry((value) => value + 1)}>Thử lại</button>}
        </div>
      ) : (
        <>
          <p role="status">{state.total} bản ghi kiểm định</p>
          {!state.items.length ? (
            <div className="review-notice">
              <h2>Không có kết quả kiểm định phù hợp</h2>
            </div>
          ) : (
            <div className="review-table-scroll">
              <table className="review-table">
                <caption className="sr-only">Kết quả kiểm định agent</caption>
                <thead>
                  <tr>
                    {['Câu hỏi', 'Kết luận', 'Nhóm lỗi', 'Thời điểm', 'Thao tác'].map((label) => (
                      <th key={label} scope="col">
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {state.items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <strong className="agent-question-preview">{item.question}</strong>
                      </td>
                      <td>{verdictLabels[item.verdict]}</td>
                      <td>
                        {item.errorCategory ? categoryLabels[item.errorCategory] : 'Chưa phân loại'}
                      </td>
                      <td>{reviewTime(item.reviewedAt)}</td>
                      <td>
                        <button
                          onClick={() => setScreen({ mode: 'detail', id: item.id, saved: false })}
                        >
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
            <nav className="review-pagination" aria-label="Phân trang kiểm định">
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
