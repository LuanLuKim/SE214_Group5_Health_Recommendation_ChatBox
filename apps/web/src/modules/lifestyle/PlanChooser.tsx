import { useEffect, useState } from 'react';
import { ApiError } from '../../lib/api';
import {
  applyPlan,
  getPlan,
  getPlanHistory,
  getTemplate,
  getTemplates,
  updateReminder,
  type AppliedPlan,
  type Goal,
  type PastPlan,
  type TemplateCatalog,
  type TemplatePreview,
} from './lifestyle-api';
import {
  GOALS,
  errorMessage,
  formatDate,
  goalLabel,
  loadProblem,
  percent,
} from './lifestyle-format';
import { Loading, Problem } from './LoadState';

type Catalog =
  | { status: 'loading' }
  | { status: 'ready'; catalog: TemplateCatalog }
  | { status: 'failed'; problem: ReturnType<typeof loadProblem> };

/** UC-12: pick a goal, browse approved templates, preview, apply or switch, and see past plans. */
export function PlanChooser() {
  const [goal, setGoal] = useState<Goal | ''>('');
  const [catalog, setCatalog] = useState<Catalog>({ status: 'loading' });
  const [reload, setReload] = useState(0);
  const [current, setCurrent] = useState<string | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setCatalog({ status: 'loading' });
    getTemplates(goal, controller.signal)
      .then((result) => setCatalog({ status: 'ready', catalog: result.data }))
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          setCatalog({ status: 'failed', problem: loadProblem(error) });
      });
    getPlan(controller.signal)
      .then((result) => setCurrent(result.data.templateTitle))
      .catch(() => {
        if (!controller.signal.aborted) setCurrent(null);
      });
    return () => controller.abort();
  }, [goal, reload]);

  if (previewId)
    return (
      <Preview
        id={previewId}
        onBack={() => setPreviewId(null)}
        onApplied={() => {
          setPreviewId(null);
          setReload((value) => value + 1);
        }}
      />
    );

  return (
    <div className="ls-stack">
      {current && (
        <p className="ls-current">
          Lộ trình hiện tại: <strong>{current}</strong>. Chọn một mẫu khác bên dưới để đổi lộ trình.
        </p>
      )}
      <div className="segmented" role="group" aria-label="Mục tiêu">
        <button type="button" aria-pressed={goal === ''} onClick={() => setGoal('')}>
          Tất cả mục tiêu
        </button>
        {GOALS.map((item) => (
          <button
            key={item.value}
            type="button"
            aria-pressed={goal === item.value}
            onClick={() => setGoal(item.value)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {catalog.status === 'loading' && <Loading label="Đang tải các lộ trình phù hợp…" />}
      {catalog.status === 'failed' && (
        <Problem problem={catalog.problem} onRetry={() => setReload((value) => value + 1)} />
      )}
      {catalog.status === 'ready' && (
        <>
          {catalog.catalog.profileMissing && (
            <p className="ls-note">
              Hồ sơ sức khỏe của bạn chưa đầy đủ nên một số lộ trình đang bị ẩn.{' '}
              <a href="#health">Cập nhật hồ sơ</a>
            </p>
          )}
          {catalog.catalog.templates.length === 0 ? (
            <div className="empty-state">
              <h3>Chưa có lộ trình phù hợp</h3>
              <p>{catalog.catalog.message ?? 'Hiện chưa có lộ trình đã duyệt cho mục tiêu này.'}</p>
            </div>
          ) : (
            <ul className="ls-cards" aria-label="Lộ trình phù hợp">
              {catalog.catalog.templates.map((template) => (
                <li key={template.id} className="feature">
                  <div className="feature-top">
                    <h3>{template.title}</h3>
                    <span className="status">{goalLabel(template.goal)}</span>
                  </div>
                  {template.summary && <p>{template.summary}</p>}
                  <p className="ls-muted">
                    {template.durationDays ? `${template.durationDays} ngày · ` : ''}
                    {template.activityCount} hoạt động
                  </p>
                  {template.notSuitableFor.length > 0 && (
                    <p className="ls-muted">Không phù hợp: {template.notSuitableFor.join(', ')}</p>
                  )}
                  <div className="ls-actions">
                    <button
                      className="secondary-button"
                      type="button"
                      onClick={() => setPreviewId(template.id)}
                    >
                      Xem trước
                    </button>
                    {template.sourceUrl && (
                      <a href={template.sourceUrl} target="_blank" rel="noreferrer">
                        Nguồn
                      </a>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <History reload={reload} />
    </div>
  );
}

function Preview({
  id,
  onBack,
  onApplied,
}: {
  id: string;
  onBack: () => void;
  onApplied: () => void;
}) {
  const [preview, setPreview] = useState<TemplatePreview | null>(null);
  const [problem, setProblem] = useState<ReturnType<typeof loadProblem> | null>(null);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<AppliedPlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [restored, setRestored] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getTemplate(id, controller.signal)
      .then((response) => setPreview(response.data))
      .catch((failure: unknown) => {
        if (!controller.signal.aborted) setProblem(loadProblem(failure));
      });
    return () => controller.abort();
  }, [id]);

  async function apply() {
    setSaving(true);
    setError(null);
    try {
      const { data } = await applyPlan(id);
      setResult(data);
    } catch (failure) {
      const conflict = failure instanceof ApiError && failure.status === 409;
      setError(conflict ? errorMessage(failure) : `Chưa áp dụng được. ${errorMessage(failure)}`);
    } finally {
      setSaving(false);
    }
  }

  async function restoreReminders(ids: string[]) {
    setRestored('Đang bật lại…');
    const outcomes = await Promise.allSettled(
      ids.map((reminderId) => updateReminder(reminderId, { enabled: true })),
    );
    const failed = outcomes.filter((item) => item.status === 'rejected').length;
    setRestored(
      failed
        ? `Bật lại được ${ids.length - failed}/${ids.length} nhắc nhở.`
        : 'Đã bật lại nhắc nhở.',
    );
  }

  if (problem) return <Problem problem={problem} onRetry={onBack} />;
  if (!preview) return <Loading label="Đang tải lộ trình…" />;

  if (result)
    return (
      <div className="ls-stack" role="status">
        <p className="ls-ok">
          {result.changed
            ? `Đã áp dụng lộ trình “${result.templateTitle}” từ ${formatDate(result.startedOn)}.`
            : `“${result.templateTitle}” vẫn là lộ trình đang dùng.`}
        </p>
        {result.remindersTurnedOff > 0 && (
          <p className="ls-note">
            {result.remindersTurnedOff} nhắc nhở gắn với hoạt động của lộ trình cũ đã tạm tắt.
          </p>
        )}
        {result.restorableReminderIds.length > 0 && (
          <div className="ls-note">
            <p>
              Có {result.restorableReminderIds.length} nhắc nhở đã tạm tắt ở lần đổi trước, nay hoạt
              động tương ứng có lại trong lộ trình này. Bạn có muốn bật lại không?
            </p>
            {restored ? (
              <p>{restored}</p>
            ) : (
              <button
                className="secondary-button"
                type="button"
                onClick={() => void restoreReminders(result.restorableReminderIds)}
              >
                Bật lại nhắc nhở
              </button>
            )}
          </div>
        )}
        <button className="primary-button" type="button" onClick={onApplied}>
          Xong
        </button>
      </div>
    );

  return (
    <article className="ls-stack" aria-labelledby="ls-preview-title">
      <button className="ls-link" type="button" onClick={onBack}>
        ← Quay lại danh sách
      </button>
      <div>
        <span className="status">{goalLabel(preview.goal)}</span>
        <h2 id="ls-preview-title">{preview.title}</h2>
        {preview.summary && <p>{preview.summary}</p>}
        {preview.durationDays && (
          <p className="ls-muted">Thời lượng: {preview.durationDays} ngày</p>
        )}
      </div>
      <section>
        <h3>Lịch hoạt động</h3>
        {preview.activities.length === 0 ? (
          <p className="ls-muted">Mẫu này chưa có hoạt động.</p>
        ) : (
          <ol className="ls-activities">
            {preview.activities.map((activity) => (
              <li key={activity.id}>
                <strong>{activity.title}</strong>
                {activity.description && <p>{activity.description}</p>}
              </li>
            ))}
          </ol>
        )}
      </section>
      {preview.notSuitableFor.length > 0 && (
        <p className="ls-note">Không phù hợp với: {preview.notSuitableFor.join(', ')}</p>
      )}
      {preview.advice && <p className="ls-note">{preview.advice}</p>}
      {preview.sourceUrl && (
        <p className="ls-muted">
          Nguồn:{' '}
          <a href={preview.sourceUrl} target="_blank" rel="noreferrer">
            {preview.sourceUrl}
          </a>
        </p>
      )}
      {error && (
        <p className="ls-error" role="alert">
          {error}
        </p>
      )}
      <div className="ls-actions">
        <button
          className="primary-button"
          type="button"
          disabled={saving || preview.current}
          onClick={() => void apply()}
        >
          {preview.current
            ? 'Đang là lộ trình hiện tại'
            : saving
              ? 'Đang áp dụng…'
              : 'Áp dụng lộ trình'}
        </button>
        <button className="secondary-button" type="button" onClick={onBack}>
          Hủy
        </button>
      </div>
    </article>
  );
}

function History({ reload }: { reload: number }) {
  const [plans, setPlans] = useState<PastPlan[] | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getPlanHistory(controller.signal)
      .then((result) => setPlans(result.data.plans))
      .catch(() => {
        if (!controller.signal.aborted) setPlans(null);
      });
    return () => controller.abort();
  }, [reload]);

  if (!plans || plans.length === 0) return null;
  return (
    <section>
      <h3>Lộ trình đã kết thúc</h3>
      <div className="ls-table-wrap">
        <table className="ls-table">
          <thead>
            <tr>
              <th scope="col">Lộ trình</th>
              <th scope="col">Từ ngày</th>
              <th scope="col">Đến ngày</th>
              <th scope="col">Số ngày</th>
              <th scope="col">Tỉ lệ hoàn thành</th>
            </tr>
          </thead>
          <tbody>
            {plans.map((plan) => (
              <tr key={plan.planId}>
                <td>{plan.templateTitle}</td>
                <td>{formatDate(plan.startedOn)}</td>
                <td>{formatDate(plan.endedOn)}</td>
                <td>{plan.days}</td>
                <td>{percent(plan.completionRate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
