import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../../lib/api';
import { getPlan, setCompletion, type TodayPlan } from './lifestyle-api';
import { errorMessage, formatDate, loadProblem, percentPoints } from './lifestyle-format';
import { Loading, Problem } from './LoadState';

type State =
  | { status: 'loading' }
  | { status: 'none' }
  | { status: 'ready'; plan: TodayPlan }
  | { status: 'failed'; problem: ReturnType<typeof loadProblem> };

/** UC-13: today's activities of the current plan, mark done or undo, streaks. */
export function TodayView({ onChoosePlan }: { onChoosePlan: () => void }) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [reload, setReload] = useState(0);
  const [pending, setPending] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading' });
    getPlan(controller.signal)
      .then((result) => setState({ status: 'ready', plan: result.data }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && error.code === 'LIFESTYLE_PLAN_NOT_FOUND')
          setState({ status: 'none' });
        else setState({ status: 'failed', problem: loadProblem(error) });
      });
    return () => controller.abort();
  }, [reload]);

  const toggle = useCallback(async (plan: TodayPlan, activityId: string, completed: boolean) => {
    setPending(activityId);
    setNotice(null);
    try {
      const { data } = await setCompletion(activityId, plan.date, completed);
      setState({
        status: 'ready',
        plan: {
          ...plan,
          progress: data.progress,
          activities: plan.activities.map((item) =>
            item.id === activityId
              ? { ...item, completed: data.completed, streak: data.streak }
              : item,
          ),
        },
      });
      setNotice({ ok: true, text: data.completed ? 'Đã lưu: hoàn thành.' : 'Đã bỏ đánh dấu.' });
      // planStreak depends on every activity; read it back from the server.
      const fresh = await getPlan().catch(() => undefined);
      if (fresh) setState({ status: 'ready', plan: fresh.data });
    } catch (error) {
      setNotice({ ok: false, text: `Chưa lưu được. ${errorMessage(error)}` });
    } finally {
      setPending(null);
    }
  }, []);

  if (state.status === 'loading') return <Loading label="Đang tải hoạt động hôm nay…" />;
  if (state.status === 'failed')
    return <Problem problem={state.problem} onRetry={() => setReload((value) => value + 1)} />;
  if (state.status === 'none')
    return (
      <div className="empty-state">
        <h3>Chưa có hoạt động để theo dõi</h3>
        <p>
          Bạn chưa áp dụng lộ trình sinh hoạt nào. Chọn một lộ trình để bắt đầu theo dõi thói quen.
        </p>
        <button className="primary-button ls-gap" type="button" onClick={onChoosePlan}>
          Chọn lộ trình
        </button>
      </div>
    );

  const { plan } = state;
  return (
    <div className="ls-stack">
      <div className="ls-summary">
        <div>
          <span className="ls-label">Lộ trình đang dùng</span>
          <strong>{plan.templateTitle}</strong>
          <span className="ls-muted">Bắt đầu {formatDate(plan.startedOn)}</span>
        </div>
        <div>
          <span className="ls-label">Hôm nay, {formatDate(plan.date)}</span>
          <strong>
            {plan.progress.completedActivities}/{plan.progress.totalActivities} hoạt động
          </strong>
          <span className="ls-muted">{percentPoints(plan.progress.completionRate)} hoàn thành</span>
        </div>
        <div>
          <span className="ls-label">Chuỗi ngày duy trì</span>
          <strong>{plan.planStreak} ngày</strong>
          <span className="ls-muted">Hoàn thành mọi hoạt động liên tiếp</span>
        </div>
      </div>

      {plan.activities.length === 0 ? (
        <p className="ls-muted">Lộ trình này chưa có hoạt động nào.</p>
      ) : (
        <ul className="ls-list" aria-label="Hoạt động hôm nay">
          {plan.activities.map((activity) => (
            <li key={activity.id} className={activity.completed ? 'ls-done' : undefined}>
              <label className="ls-check">
                <input
                  type="checkbox"
                  checked={activity.completed}
                  disabled={pending !== null}
                  onChange={() => void toggle(plan, activity.id, !activity.completed)}
                />
                <span>{activity.title}</span>
              </label>
              <span className="status">
                {pending === activity.id ? 'Đang lưu…' : `Chuỗi ${activity.streak} ngày`}
              </span>
            </li>
          ))}
        </ul>
      )}
      {notice && (
        <p className={notice.ok ? 'ls-ok' : 'ls-error'} role={notice.ok ? 'status' : 'alert'}>
          {notice.text}
        </p>
      )}
    </div>
  );
}
