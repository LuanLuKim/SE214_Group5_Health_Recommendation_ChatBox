import { useEffect, useRef, useState } from 'react';
import type { AgentCheck } from '@health/contracts';
import { ApiError } from '../../lib/api';
import { getAgentCheck } from './agent-check-api';
import {
  agentReadError,
  categoryLabels,
  parseAgentCheck,
  verdictLabels,
} from './agent-check-state';
import { reviewTime } from './review-state';

export function AgentCheckDetail({
  id,
  saved,
  onBack,
}: {
  id: string;
  saved: boolean;
  onBack: () => void;
}) {
  const [state, setState] = useState<
    | { status: 'loading' }
    | { status: 'error'; message: string; retry: boolean }
    | { status: 'ready'; item: AgentCheck }
  >({ status: 'loading' });
  const [retry, setRetry] = useState(0),
    heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading' });
    void getAgentCheck(id, controller.signal)
      .then(({ data }) => {
        if (!controller.signal.aborted) {
          const item = parseAgentCheck(data);
          if (item.id !== id) throw new Error('Invalid check ID');
          setState({ status: 'ready', item });
        }
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted)
          setState({
            status: 'error',
            message: agentReadError(err),
            retry: !(err instanceof ApiError && [401, 403, 404].includes(err.status)),
          });
      });
    return () => controller.abort();
  }, [id, retry]);
  useEffect(() => {
    heading.current?.focus();
  }, [state.status]);
  return (
    <section className="review-detail" aria-label="Chi tiết kiểm định">
      <button className="feedback-back" onClick={onBack}>
        ← Về danh sách kiểm định
      </button>
      <h2 ref={heading} tabIndex={-1}>
        Kết quả kiểm định
      </h2>
      {state.status === 'loading' ? (
        <p role="status">Đang tải kết quả kiểm định…</p>
      ) : state.status === 'error' ? (
        <div className="review-notice" role="alert">
          <p>{state.message}</p>
          {state.retry && <button onClick={() => setRetry((value) => value + 1)}>Thử lại</button>}
        </div>
      ) : (
        <>
          {saved && (
            <p role="status" className="review-notice">
              Đã lưu và đọc lại kết quả kiểm định.
            </p>
          )}
          <div className="review-detail-columns">
            <dl className="review-card">
              <div className="review-field">
                <dt>Câu hỏi</dt>
                <dd>{state.item.question}</dd>
              </div>
              <div className="review-field">
                <dt>Câu trả lời</dt>
                <dd>{state.item.answer}</dd>
              </div>
              <div className="review-field">
                <dt>Nguồn tham chiếu</dt>
                <dd>
                  {state.item.references.length ? (
                    <ul>
                      {state.item.references.map((source, index) => (
                        <li key={index}>
                          <a href={source.url} target="_blank" rel="noopener noreferrer">
                            {source.name}
                          </a>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    'Không có nguồn tham chiếu'
                  )}
                </dd>
              </div>
            </dl>
            <dl className="review-card">
              <div className="review-field">
                <dt>Kết luận</dt>
                <dd>{verdictLabels[state.item.verdict]}</dd>
              </div>
              <div className="review-field">
                <dt>Nhóm lỗi</dt>
                <dd>
                  {state.item.errorCategory
                    ? categoryLabels[state.item.errorCategory]
                    : 'Chưa phân loại'}
                </dd>
              </div>
              <div className="review-field">
                <dt>Ghi chú</dt>
                <dd>{state.item.note || 'Không có ghi chú'}</dd>
              </div>
              <div className="review-field">
                <dt>Người kiểm định (ID)</dt>
                <dd>{state.item.reviewerId ?? 'Không còn thông tin tài khoản'}</dd>
              </div>
              <div className="review-field">
                <dt>Thời điểm kiểm định</dt>
                <dd>{reviewTime(state.item.reviewedAt)}</dd>
              </div>
            </dl>
          </div>
        </>
      )}
    </section>
  );
}
