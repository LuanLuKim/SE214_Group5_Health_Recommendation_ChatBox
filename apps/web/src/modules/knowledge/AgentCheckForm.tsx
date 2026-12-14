import { useEffect, useRef, useState } from 'react';
import {
  agentCheckInputSchema,
  type AgentCheck,
  type AgentCheckInput,
  type AgentCheckReference,
} from '@health/contracts';
import { ApiError } from '../../lib/api';
import { createAgentCheck } from './agent-check-api';
import { agentReadError, categoryLabels, parseAgentCheck } from './agent-check-state';

export function AgentCheckForm({
  onBack,
  onSaved,
}: {
  onBack: () => void;
  onSaved: (item: AgentCheck) => void;
}) {
  const [input, setInput] = useState<AgentCheckInput>({
    question: '',
    answer: '',
    references: [],
    verdict: 'PASS',
    note: '',
    errorCategory: null,
  });
  const [busy, setBusy] = useState(false),
    [blocked, setBlocked] = useState(false),
    [error, setError] = useState('');
  const lock = useRef(false),
    controller = useRef<AbortController | null>(null),
    heading = useRef<HTMLHeadingElement>(null),
    errorRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    heading.current?.focus();
    return () => controller.current?.abort();
  }, []);
  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);
  function updateSource(index: number, field: keyof AgentCheckReference, value: string) {
    setInput((old) => ({
      ...old,
      references: old.references.map((source, i) =>
        i === index ? { ...source, [field]: value } : source,
      ),
    }));
  }
  async function submit() {
    if (lock.current || blocked) return;
    const parsed = agentCheckInputSchema.safeParse(input);
    if (!parsed.success) {
      const field = parsed.error.issues[0]?.path[0];
      setError(
        field === 'question'
          ? 'Câu hỏi cần từ 1 đến 4000 ký tự.'
          : field === 'answer'
            ? 'Câu trả lời cần từ 1 đến 12000 ký tự.'
            : field === 'references'
              ? 'Mỗi nguồn cần tên (1–200 ký tự) và URL HTTP/HTTPS hợp lệ (tối đa 2000 ký tự), không chứa tài khoản hoặc mật khẩu.'
              : 'Ghi chú tối đa 3000 ký tự; vui lòng kiểm tra kết luận và nhóm lỗi.',
      );
      return;
    }
    lock.current = true;
    setBusy(true);
    setError('');
    const request = new AbortController();
    controller.current = request;
    try {
      const response = await createAgentCheck(parsed.data, request.signal);
      if (!request.signal.aborted) onSaved(parseAgentCheck(response.data));
    } catch (err) {
      if (request.signal.aborted) return;
      const status = err instanceof ApiError ? err.status : 0;
      if ([400, 413, 429].includes(status))
        setError(
          status === 400 && err instanceof ApiError
            ? err.message
            : status === 413
              ? 'Nội dung vượt giới hạn yêu cầu. Vui lòng rút ngắn.'
              : 'Bạn gửi quá nhiều yêu cầu. Vui lòng chờ rồi thử lại.',
        );
      else {
        setBlocked(true);
        setError(
          [401, 403].includes(status)
            ? agentReadError(err)
            : 'Chưa xác nhận được kết quả lưu. Về danh sách và đọc lại trước khi ghi một lần kiểm định mới.',
        );
      }
    } finally {
      lock.current = false;
      if (!request.signal.aborted) setBusy(false);
    }
  }
  return (
    <section className="review-detail" aria-label="Ghi kiểm định agent">
      <button className="feedback-back" onClick={onBack} disabled={busy}>
        ← Về danh sách kiểm định
      </button>
      <h2 ref={heading} tabIndex={-1}>
        Ghi kết quả kiểm định thủ công
      </h2>
      <p>Nhập ca hỏi–đáp tổng hợp và kết luận của chuyên gia.</p>
      {error && (
        <div ref={errorRef} tabIndex={-1} className="review-notice" role="alert">
          <p>{error}</p>
          {blocked && <button onClick={onBack}>Về danh sách để kiểm tra</button>}
        </div>
      )}
      <form
        className="review-card review-decision-form agent-check-form"
        aria-label="Biểu mẫu kiểm định"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <fieldset disabled={busy || blocked}>
          <legend>Ca kiểm định tổng hợp</legend>
          <label>
            Câu hỏi (bắt buộc, tối đa 4000 ký tự)
            <textarea
              value={input.question}
              maxLength={4000}
              onChange={(event) => setInput((old) => ({ ...old, question: event.target.value }))}
            />
          </label>
          <label>
            Câu trả lời (bắt buộc, tối đa 12000 ký tự)
            <textarea
              value={input.answer}
              maxLength={12000}
              onChange={(event) => setInput((old) => ({ ...old, answer: event.target.value }))}
            />
          </label>
          <fieldset>
            <legend>Nguồn tham chiếu ({input.references.length}/20)</legend>
            <p>Có thể để trống để ghi nhận ca thiếu nguồn.</p>
            {input.references.map((source, index) => (
              <div className="agent-source" key={index}>
                <label>
                  Tên nguồn {index + 1}
                  <input
                    value={source.name}
                    maxLength={200}
                    onChange={(event) => updateSource(index, 'name', event.target.value)}
                  />
                </label>
                <label>
                  URL nguồn {index + 1}
                  <input
                    value={source.url}
                    maxLength={2000}
                    onChange={(event) => updateSource(index, 'url', event.target.value)}
                  />
                </label>
                <button
                  type="button"
                  aria-label={`Xóa nguồn ${index + 1}`}
                  onClick={() =>
                    setInput((old) => ({
                      ...old,
                      references: old.references.filter((_, i) => i !== index),
                    }))
                  }
                >
                  Xóa nguồn
                </button>
              </div>
            ))}
            <button
              type="button"
              disabled={input.references.length >= 20}
              onClick={() =>
                setInput((old) => ({
                  ...old,
                  references: [...old.references, { name: '', url: '' }],
                }))
              }
            >
              Thêm nguồn
            </button>
          </fieldset>
          <div className="feedback-filter-grid">
            <label>
              Kết luận
              <select
                aria-label="Kết luận"
                value={input.verdict}
                onChange={(event) =>
                  setInput((old) => ({
                    ...old,
                    verdict: event.target.value as AgentCheckInput['verdict'],
                  }))
                }
              >
                <option value="PASS">Đạt</option>
                <option value="FAIL">Không đạt</option>
              </select>
            </label>
            <label>
              Nhóm lỗi
              <select
                aria-label="Nhóm lỗi"
                value={input.errorCategory ?? ''}
                onChange={(event) =>
                  setInput((old) => ({
                    ...old,
                    errorCategory: (event.target.value || null) as AgentCheckInput['errorCategory'],
                  }))
                }
              >
                <option value="">Chưa phân loại</option>
                {Object.entries(categoryLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Ghi chú (tối đa 3000 ký tự)
            <textarea
              value={input.note}
              maxLength={3000}
              onChange={(event) => setInput((old) => ({ ...old, note: event.target.value }))}
            />
          </label>
          <button className="review-primary" type="submit">
            {busy ? 'Đang lưu…' : 'Lưu kết quả kiểm định'}
          </button>
        </fieldset>
      </form>
    </section>
  );
}
