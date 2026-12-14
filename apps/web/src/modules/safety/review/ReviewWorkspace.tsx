import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../../../lib/api';
import { formatRuleDate } from '../rules';
import { M1ReviewDetail } from './ReviewDetail';
import { loadDetail, loadQueue, pageSize, type Subject } from './reviews';

type Reload = { onReload: () => void };
type Result<T> = { data: T } | { error: unknown } | null;

function useReviewRequest<T>(load: (signal: AbortSignal) => Promise<T>) {
  const [result, setResult] = useState<Result<T>>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const request = new AbortController();
    load(request.signal).then(
      (data) => {
        if (!request.signal.aborted) setResult({ data });
      },
      (error) => {
        if (!request.signal.aborted) setResult({ error });
      },
    );
    return () => request.abort();
  }, [load, attempt]);
  function retry() {
    setResult(null);
    setAttempt((n) => n + 1);
  }
  return { result, retry };
}

export function ReviewError({
  error,
  onReload,
  onRetry = onReload,
}: Reload & { error: unknown; onRetry?: () => void }) {
  const api = error instanceof ApiError ? error : null;
  const stale = api?.status === 404 || api?.status === 409;
  return (
    <div role="alert" className="m1-message">
      <strong>{stale ? 'Mục đã thay đổi hoặc đã rời hàng đợi.' : 'Không thể tải nội dung.'}</strong>
      <p>{api?.message || 'Vui lòng kiểm tra kết nối và thử lại.'}</p>
      {api?.requestId && <small>Mã yêu cầu · {api.requestId}</small>}
      {api?.status === 401 ? (
        <a href="#login">Đăng nhập lại</a>
      ) : (
        api?.status !== 403 && (
          <button type="button" onClick={stale ? onReload : onRetry}>
            {stale ? 'Tải lại danh sách' : 'Thử lại'}
          </button>
        )
      )}
    </div>
  );
}

function SelectedReview({ subject, id, onReload }: Reload & { subject: Subject; id: string }) {
  const { result, retry } = useReviewRequest(
    useCallback((signal: AbortSignal) => loadDetail(subject, id, signal), [subject, id]),
  );
  if (!result)
    return (
      <p className="m1-message" role="status">
        Đang tải chi tiết…
      </p>
    );
  if ('error' in result)
    return <ReviewError error={result.error} onReload={onReload} onRetry={retry} />;
  return <M1ReviewDetail detail={result.data} />;
}

function ReviewPage({
  subject,
  offset,
  onPage,
  onReload,
}: Reload & {
  subject: Subject;
  offset: number;
  onPage: (offset: number) => void;
}) {
  const { result, retry } = useReviewRequest(
    useCallback((signal: AbortSignal) => loadQueue(subject, offset, signal), [subject, offset]),
  );
  const [selection, setSelection] = useState<string>();

  if (!result)
    return (
      <p className="m1-message" role="status">
        Đang tải hàng đợi…
      </p>
    );
  if ('error' in result)
    return <ReviewError error={result.error} onReload={onReload} onRetry={retry} />;
  const { items, total } = result.data;
  const selected = selection ?? items[0]?.id;
  if (!selected)
    return (
      <div className="m1-message" role="status">
        {offset > 0 ? (
          <button type="button" onClick={onReload}>
            Quay lại trang đầu
          </button>
        ) : (
          <p>Không có {subject === 'RULE' ? 'quy tắc' : 'đoạn tài liệu'} nào chờ duyệt.</p>
        )}
      </div>
    );
  return (
    <div className="m1-layout">
      <section className="m1-list" aria-label="Hàng đợi">
        <div className="m1-count">
          Chờ duyệt <span>{total}</span>
        </div>
        <div className="m1-items">
          {items.map((item) => (
            <button
              type="button"
              key={item.id}
              aria-pressed={selected === item.id}
              onClick={() => setSelection(item.id)}
            >
              <strong>{item.title}</strong>
              <small>{item.sourceName || 'Chưa có tên nguồn'}</small>
              <small>{formatRuleDate(item.updatedAt)}</small>
            </button>
          ))}
        </div>
        {total > pageSize && (
          <div className="m1-pages">
            <button type="button" disabled={offset === 0} onClick={() => onPage(offset - pageSize)}>
              Trước
            </button>
            <span>
              {offset + 1}–{offset + items.length} / {total}
            </span>
            <button
              type="button"
              disabled={offset + items.length >= total}
              onClick={() => onPage(offset + pageSize)}
            >
              Sau
            </button>
          </div>
        )}
      </section>
      <div className="m1-panel" aria-live="polite">
        <SelectedReview key={selected} subject={subject} id={selected} onReload={onReload} />
      </div>
    </div>
  );
}

export function ReviewWorkspace() {
  const [subject, setSubject] = useState<Subject>('RULE');
  const [offset, setOffset] = useState(0);
  const [revision, setRevision] = useState(0);
  function reload() {
    setOffset(0);
    setRevision((value) => value + 1);
  }
  return (
    <section className="m1-review" aria-label="Nội dung chờ duyệt">
      <div className="m1-toolbar">
        <div role="group" aria-label="Loại nội dung">
          {(['RULE', 'CHUNK'] as const).map((type) => (
            <button
              type="button"
              key={type}
              aria-pressed={subject === type}
              onClick={() => {
                setSubject(type);
                setOffset(0);
              }}
            >
              {type === 'RULE' ? 'Quy tắc cảnh báo' : 'Tài liệu M7'}
            </button>
          ))}
        </div>
        <button type="button" onClick={reload}>
          <span aria-hidden="true">↻</span> Tải lại
        </button>
      </div>
      <ReviewPage
        key={[subject, offset, revision].join(':')}
        subject={subject}
        offset={offset}
        onPage={setOffset}
        onReload={reload}
      />
    </section>
  );
}
