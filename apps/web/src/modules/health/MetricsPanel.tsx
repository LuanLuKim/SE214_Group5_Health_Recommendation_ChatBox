import { useEffect, useState, type FormEvent } from 'react';
import type { HealthMetricsPeriod, HealthMetricsView } from '@health/contracts';
import { MetricsTable, SleepChart, WeightChart } from './MetricsCharts';
import { Recovery } from './Recovery';
import { getMetrics, saveMetricSafely } from './metrics-api';
import {
  METRIC_FIELD_ORDER,
  METRIC_SAVE_UNSURE_MESSAGE,
  PERIODS,
  changeText,
  emptyMetricDraft,
  formatDecimal,
  formatMetric,
  insightLabel,
  metricErrors,
  metricSaveFailedText,
  metricsProblem,
  toMetricInput,
  todayIso,
  windowDates,
  type MetricDraft,
  type MetricField,
  type MetricsProblemKind,
} from './metrics-format';
import { formatDate } from './statistics-format';

type State =
  | { status: 'loading' }
  | { status: 'failed'; problem: { kind: MetricsProblemKind; message: string } }
  | { status: 'ready'; view: HealthMetricsView };

type Notice = { ok: boolean; text: string; kind?: MetricsProblemKind };

/** UC-05: enter the day's weight and sleep, then read the week or month as charts and comments. */
export function MetricsPanel({ refreshKey = 0 }: { refreshKey?: number }) {
  const [period, setPeriod] = useState<HealthMetricsPeriod>('week');
  const [state, setState] = useState<State>({ status: 'loading' });
  const [reload, setReload] = useState(0);
  const [draft, setDraft] = useState<MetricDraft>(() => emptyMetricDraft());
  const [errors, setErrors] = useState<Partial<Record<MetricField, string>>>({});
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  // `refreshKey` changes when the profile form saves, because that also records today's weight.
  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading' });
    getMetrics(period, controller.signal)
      .then(({ data }) => setState({ status: 'ready', view: data }))
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          setState({ status: 'failed', problem: metricsProblem(error) });
      });
    return () => controller.abort();
  }, [period, reload, refreshKey]);

  const [slow, setSlow] = useState(false);
  const dirty = draft.weightKg.trim() !== '' || draft.sleepHours.trim() !== '';

  // Closing or reloading the tab would drop typed values and could cut a save short.
  useEffect(() => {
    if (!dirty && !saving) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, saving]);

  // A slow answer should say so, instead of looking frozen.
  useEffect(() => {
    if (!saving) {
      setSlow(false);
      return;
    }
    const timer = window.setTimeout(() => setSlow(true), 3000);
    return () => window.clearTimeout(timer);
  }, [saving]);

  const save = async () => {
    if (saving) return;
    const found = metricErrors(draft);
    setErrors(found);
    const first = METRIC_FIELD_ORDER.find((field) => found[field]);
    if (first) {
      setNotice(null);
      document.getElementById(first === 'values' ? 'mt-weightKg' : `mt-${first}`)?.focus();
      return;
    }
    const entry = toMetricInput(draft);
    if (!entry) return;
    setSaving(true);
    setNotice(null);
    try {
      const outcome = await saveMetricSafely(entry.date, entry.body);
      if (outcome.kind === 'saved') {
        const outside =
          state.status === 'ready' && (entry.date < state.view.from || entry.date > state.view.to);
        // Only after the server confirmed it (NFR-04).
        setNotice({
          ok: true,
          text: `Đã lưu chỉ số ngày ${formatDate(entry.date)}.${outside ? ' Ngày này nằm ngoài khoảng đang xem; chọn khoảng dài hơn để thấy.' : ''}`,
        });
        // Fields are locked while saving, so what is cleared is exactly what was sent.
        setDraft((current) => ({ ...current, weightKg: '', sleepHours: '' }));
        setErrors({});
        setReload((value) => value + 1);
      } else if (outcome.kind === 'unsure') {
        setNotice({ ok: false, text: METRIC_SAVE_UNSURE_MESSAGE, kind: 'timeout' });
      } else {
        setNotice({
          ok: false,
          text: metricSaveFailedText(outcome.problem),
          kind: outcome.problem.kind,
        });
      }
    } finally {
      setSaving(false);
    }
  };

  // 401 and a consent 403 need different next steps; everything else shows as a normal error.
  const blocked =
    state.status === 'failed' &&
    (state.problem.kind === 'login' || state.problem.kind === 'consent')
      ? { kind: state.problem.kind, message: state.problem.message }
      : null;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void save();
  };

  return (
    <section className="mt-card" aria-labelledby="mt-title">
      <h2 id="mt-title">Chỉ số theo ngày</h2>

      {notice && (
        <div
          className={notice.ok ? 'mt-notice mt-ok' : 'mt-notice mt-error'}
          role={notice.ok ? 'status' : 'alert'}
        >
          <p>{notice.text}</p>
          {(notice.kind === 'login' || notice.kind === 'consent') && (
            <Recovery kind={notice.kind} onRetry={() => void save()} disabled={saving} />
          )}
        </div>
      )}

      {blocked ? (
        <div className="mt-problem" role="alert">
          <p>{blocked.message}</p>
          <Recovery kind={blocked.kind} onRetry={() => setReload((value) => value + 1)} />
        </div>
      ) : (
        <>
          <form className="mt-form" onSubmit={submit} noValidate aria-busy={saving}>
            <fieldset className="mt-fieldset" disabled={saving}>
              <div className="mt-grid-form">
                <div className="mt-field">
                  <label htmlFor="mt-date">Ngày</label>
                  <input
                    id="mt-date"
                    type="date"
                    max={todayIso()}
                    value={draft.date}
                    aria-invalid={errors.date ? true : undefined}
                    aria-describedby={errors.date ? 'mt-date-error' : undefined}
                    onChange={(event) => setDraft({ ...draft, date: event.target.value })}
                  />
                  {errors.date && (
                    <span id="mt-date-error" className="mt-field-error">
                      {errors.date}
                    </span>
                  )}
                </div>
                <div className="mt-field">
                  <label htmlFor="mt-weightKg">Cân nặng (kg)</label>
                  <input
                    id="mt-weightKg"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    value={draft.weightKg}
                    aria-invalid={errors.weightKg || errors.values ? true : undefined}
                    aria-describedby={
                      errors.weightKg
                        ? 'mt-weightKg-error'
                        : errors.values
                          ? 'mt-values-error'
                          : undefined
                    }
                    onChange={(event) => setDraft({ ...draft, weightKg: event.target.value })}
                  />
                  {errors.weightKg && (
                    <span id="mt-weightKg-error" className="mt-field-error">
                      {errors.weightKg}
                    </span>
                  )}
                </div>
                <div className="mt-field">
                  <label htmlFor="mt-sleepHours">Giờ ngủ (giờ)</label>
                  <input
                    id="mt-sleepHours"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    value={draft.sleepHours}
                    aria-invalid={errors.sleepHours || errors.values ? true : undefined}
                    aria-describedby={errors.sleepHours ? 'mt-sleepHours-error' : undefined}
                    onChange={(event) => setDraft({ ...draft, sleepHours: event.target.value })}
                  />
                  {errors.sleepHours && (
                    <span id="mt-sleepHours-error" className="mt-field-error">
                      {errors.sleepHours}
                    </span>
                  )}
                </div>
              </div>
              {errors.values && (
                <span id="mt-values-error" className="mt-field-error" role="alert">
                  {errors.values}
                </span>
              )}
              <p className="mt-hint">
                Mỗi ngày một bản ghi. Ghi lại cùng ngày sẽ cập nhật bản ghi đó, ô để trống thì giữ
                nguyên giá trị đã lưu.
              </p>
              <div className="mt-actions">
                <button className="primary-button" type="submit" disabled={saving}>
                  {saving ? 'Đang lưu…' : 'Lưu chỉ số'}
                </button>
              </div>
              {saving && slow && (
                <p className="mt-hint" role="status">
                  Máy chủ đang phản hồi chậm. Vui lòng đợi, đừng đóng trang.
                </p>
              )}
            </fieldset>
          </form>

          <div className="segmented mt-period" role="group" aria-label="Khoảng thời gian xem">
            {PERIODS.map((item) => (
              <button
                key={item.value}
                type="button"
                aria-pressed={period === item.value}
                onClick={() => setPeriod(item.value)}
              >
                {item.label}
              </button>
            ))}
          </div>

          {state.status === 'loading' && (
            <p className="mt-muted" role="status">
              Đang tải chỉ số…
            </p>
          )}
          {state.status === 'failed' && (
            <div className="mt-problem" role="alert">
              <p>{state.problem.message}</p>
              <button
                className="secondary-button"
                type="button"
                onClick={() => setReload((value) => value + 1)}
              >
                Thử lại
              </button>
            </div>
          )}
          {state.status === 'ready' && (
            <MetricsResult view={state.view} onRetry={() => setReload((value) => value + 1)} />
          )}
        </>
      )}
    </section>
  );
}

function MetricsResult({ view, onRetry }: { view: HealthMetricsView; onRetry: () => void }) {
  const dates = windowDates(view.from, view.to);
  const empty = view.points.length === 0;
  return (
    <div className="mt-result">
      <p className="mt-muted">
        {formatDate(view.from)} – {formatDate(view.to)}
      </p>
      {empty && (
        <p className="mt-muted" role="status">
          {view.message ?? 'Chưa có dữ liệu trong khoảng thời gian này.'}
        </p>
      )}
      <div className="mt-charts">
        <WeightChart points={view.points} dates={dates} unit={view.units.weightKg} />
        <SleepChart points={view.points} dates={dates} unit={view.units.sleepHours} />
      </div>
      <MetricsTable points={view.points} units={view.units} />

      {view.insightsStatus === 'UNAVAILABLE' && (
        <div className="mt-problem" role="status">
          <p>{view.message ?? 'Chưa tạo được nhận xét lúc này. Biểu đồ vẫn dùng được.'}</p>
          <button className="secondary-button" type="button" onClick={onRetry}>
            Thử lại
          </button>
        </div>
      )}

      {view.insightsStatus === 'OK' && view.summary && (
        <dl className="mt-summary">
          {view.summary.weight && (
            <div>
              <dt>Cân nặng ({view.summary.weight.count} lần ghi)</dt>
              <dd>
                Trung bình {formatMetric(view.summary.weight.average, view.units.weightKg)}, thấp
                nhất {formatMetric(view.summary.weight.min, view.units.weightKg)}, cao nhất{' '}
                {formatMetric(view.summary.weight.max, view.units.weightKg)};{' '}
                {changeText(view.summary.weight)}.
              </dd>
            </div>
          )}
          {view.summary.sleep && (
            <div>
              <dt>Giờ ngủ ({view.summary.sleep.count} lần ghi)</dt>
              <dd>
                Trung bình {formatDecimal(view.summary.sleep.average)} {view.units.sleepHours}, ít
                nhất {formatDecimal(view.summary.sleep.min)}, nhiều nhất{' '}
                {formatDecimal(view.summary.sleep.max)}.
              </dd>
            </div>
          )}
        </dl>
      )}

      {view.insightsStatus === 'OK' && view.insights.length > 0 && (
        <div className="mt-insights">
          <h3>Nhận xét</h3>
          <ul>
            {view.insights.map((insight) => (
              <li key={insight.code} className={`mt-insight mt-${insight.severity.toLowerCase()}`}>
                <span aria-hidden="true">{insight.symbol}</span>{' '}
                <strong>{insightLabel(insight.severity)}:</strong> {insight.message}
              </li>
            ))}
          </ul>
          <p className="mt-muted">Nhận xét chỉ mang tính tham khảo, không phải chẩn đoán.</p>
        </div>
      )}
    </div>
  );
}
