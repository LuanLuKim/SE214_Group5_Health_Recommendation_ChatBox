import { useEffect, useState, type FormEvent } from 'react';
import {
  createReminder,
  deleteReminder,
  getPlan,
  getReminders,
  updateReminder,
  type Channel,
  type PlanActivity,
  type Reminder,
  type ReminderInput,
  type ReminderList,
} from './lifestyle-api';
import {
  EMPTY_DRAFT,
  WEEKDAYS,
  daysLabel,
  draftErrors,
  errorMessage,
  formatDateTime,
  loadProblem,
  type Draft,
} from './lifestyle-format';
import { Loading, Problem } from './LoadState';

const CHANNELS: { value: Channel; label: string }[] = [
  { value: 'EMAIL', label: 'Email' },
  { value: 'WEB_PUSH', label: 'Thông báo trình duyệt' },
];
const channelLabel = (channel: Channel) =>
  CHANNELS.find((item) => item.value === channel)?.label ?? channel;

const DELIVERY: Record<string, string> = {
  PENDING: 'Đang chờ gửi',
  SENT: 'Đã gửi',
  FAILED: 'Gửi lỗi',
};

/** UC-14: create, edit, turn on or off and delete reminders. */
export function Reminders() {
  const [list, setList] = useState<ReminderList | null>(null);
  const [problem, setProblem] = useState<ReturnType<typeof loadProblem> | null>(null);
  const [reload, setReload] = useState(0);
  const [activities, setActivities] = useState<PlanActivity[]>([]);
  const [editing, setEditing] = useState<Reminder | 'new' | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setProblem(null);
    getReminders(controller.signal)
      .then((result) => setList(result.data))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setProblem(loadProblem(error));
      });
    getPlan(controller.signal)
      .then((result) =>
        setActivities(
          result.data.activities.map(({ id, title }) => ({ id, title, description: null })),
        ),
      )
      .catch(() => {
        if (!controller.signal.aborted) setActivities([]);
      });
    return () => controller.abort();
  }, [reload]);

  async function run(id: string, action: () => Promise<unknown>, done: string) {
    setBusy(id);
    setNotice(null);
    try {
      await action();
      setNotice({ ok: true, text: done });
      setReload((value) => value + 1);
    } catch (error) {
      setNotice({ ok: false, text: errorMessage(error) });
    } finally {
      setBusy(null);
    }
  }

  if (problem) return <Problem problem={problem} onRetry={() => setReload((value) => value + 1)} />;
  if (!list) return <Loading label="Đang tải nhắc nhở…" />;

  if (editing)
    return (
      <ReminderForm
        reminder={editing === 'new' ? null : editing}
        activities={activities}
        availableChannels={list.availableChannels}
        onCancel={() => setEditing(null)}
        onSaved={(text) => {
          setEditing(null);
          setNotice({ ok: true, text });
          setReload((value) => value + 1);
        }}
      />
    );

  return (
    <div className="ls-stack">
      <div className="ls-actions">
        <button className="primary-button" type="button" onClick={() => setEditing('new')}>
          Tạo nhắc nhở
        </button>
      </div>
      {notice && (
        <p className={notice.ok ? 'ls-ok' : 'ls-error'} role={notice.ok ? 'status' : 'alert'}>
          {notice.text}
        </p>
      )}
      {list.reminders.length === 0 ? (
        <div className="empty-state">
          <h3>Chưa có nhắc nhở</h3>
          <p>Tạo nhắc nhở để được báo khi đến giờ thực hiện hoạt động.</p>
        </div>
      ) : (
        <ul className="ls-cards" aria-label="Nhắc nhở của bạn">
          {list.reminders.map((reminder) => (
            <li key={reminder.id} className="feature">
              <div className="feature-top">
                <h3>{reminder.content}</h3>
                <span className="status">
                  {reminder.enabled
                    ? 'Đang bật'
                    : reminder.disabledReason === 'PLAN_SWITCH'
                      ? 'Tạm tắt do đổi lộ trình'
                      : 'Đã tắt'}
                </span>
              </div>
              <p>
                <strong>{reminder.localTime}</strong> · {daysLabel(reminder.daysOfWeek)} ·{' '}
                {channelLabel(reminder.channel)}
              </p>
              {reminder.nextSendAt && (
                <p className="ls-muted">
                  Lần gửi kế tiếp: {formatDateTime(reminder.nextSendAt, reminder.timezone)}
                </p>
              )}
              {reminder.lastDelivery && (
                <p className={reminder.lastDelivery.status === 'FAILED' ? 'ls-error' : 'ls-muted'}>
                  Lần gần nhất:{' '}
                  {DELIVERY[reminder.lastDelivery.status] ?? reminder.lastDelivery.status} (
                  {formatDateTime(reminder.lastDelivery.scheduledFor, reminder.timezone)})
                </p>
              )}
              <div className="ls-actions">
                <button
                  className="secondary-button"
                  type="button"
                  disabled={busy !== null}
                  onClick={() =>
                    void run(
                      reminder.id,
                      () => updateReminder(reminder.id, { enabled: !reminder.enabled }),
                      reminder.enabled ? 'Đã tắt nhắc nhở.' : 'Đã bật nhắc nhở.',
                    )
                  }
                >
                  {busy === reminder.id ? 'Đang lưu…' : reminder.enabled ? 'Tắt' : 'Bật'}
                </button>
                <button
                  className="secondary-button"
                  type="button"
                  disabled={busy !== null}
                  onClick={() => setEditing(reminder)}
                >
                  Sửa
                </button>
                <button
                  className="secondary-button"
                  type="button"
                  disabled={busy !== null}
                  onClick={() => {
                    if (window.confirm(`Xóa nhắc nhở “${reminder.content}”?`))
                      void run(reminder.id, () => deleteReminder(reminder.id), 'Đã xóa nhắc nhở.');
                  }}
                >
                  Xóa
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ReminderForm({
  reminder,
  activities,
  availableChannels,
  onCancel,
  onSaved,
}: {
  reminder: Reminder | null;
  activities: PlanActivity[];
  availableChannels: Channel[];
  onCancel: () => void;
  onSaved: (text: string) => void;
}) {
  const [draft, setDraft] = useState<Draft>(
    reminder
      ? {
          content: reminder.content,
          activityId: reminder.activityId ?? '',
          localTime: reminder.localTime.slice(0, 5),
          daysOfWeek: reminder.daysOfWeek,
          channel: reminder.channel,
        }
      : { ...EMPTY_DRAFT, channel: availableChannels[0] ?? 'EMAIL' },
  );
  const [errors, setErrors] = useState<ReturnType<typeof draftErrors>>({});
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const channelReady = availableChannels.includes(draft.channel);

  function toggleDay(day: number) {
    setDraft((value) => ({
      ...value,
      daysOfWeek: value.daysOfWeek.includes(day)
        ? value.daysOfWeek.filter((item) => item !== day)
        : [...value.daysOfWeek, day].sort((a, b) => a - b),
    }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const found = draftErrors(draft);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    const input: ReminderInput = {
      localTime: draft.localTime,
      daysOfWeek: draft.daysOfWeek,
      channel: draft.channel,
    };
    // Send the link only when it changed: an activity of a previous plan is no longer valid input.
    if (!reminder || draft.activityId !== (reminder.activityId ?? ''))
      input.activityId = draft.activityId || null;
    if (draft.content.trim()) input.content = draft.content.trim();
    setSaving(true);
    setFailure(null);
    try {
      if (reminder) await updateReminder(reminder.id, input);
      else await createReminder({ ...input, enabled: channelReady });
      onSaved(
        reminder
          ? 'Đã lưu thay đổi nhắc nhở.'
          : channelReady
            ? 'Đã tạo nhắc nhở.'
            : 'Đã tạo nhắc nhở ở trạng thái tắt vì kênh gửi chưa khả dụng.',
      );
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="ls-form" onSubmit={(event) => void submit(event)} noValidate>
      <h2>{reminder ? 'Sửa nhắc nhở' : 'Tạo nhắc nhở'}</h2>
      {!channelReady && (
        <p className="ls-note">
          Kênh “{channelLabel(draft.channel)}” chưa được cấu hình nên chưa gửi được nhắc nhở. Nhắc
          nhở mới sẽ được lưu ở trạng thái tắt; bật lại khi kênh sẵn sàng.
        </p>
      )}
      {activities.length > 0 && (
        <label>
          Hoạt động trong lộ trình (không bắt buộc)
          <select
            value={draft.activityId}
            onChange={(event) => setDraft({ ...draft, activityId: event.target.value })}
          >
            <option value="">Không gắn hoạt động</option>
            {activities.map((activity) => (
              <option key={activity.id} value={activity.id}>
                {activity.title}
              </option>
            ))}
          </select>
        </label>
      )}
      <label>
        Nội dung
        <input
          value={draft.content}
          maxLength={200}
          placeholder={
            draft.activityId ? 'Để trống thì dùng tên hoạt động' : 'Ví dụ: Uống một cốc nước'
          }
          aria-invalid={Boolean(errors.content)}
          aria-describedby={errors.content ? 'ls-err-content' : undefined}
          onChange={(event) => setDraft({ ...draft, content: event.target.value })}
        />
        {errors.content && (
          <span id="ls-err-content" className="ls-field-error">
            {errors.content}
          </span>
        )}
      </label>
      <label>
        Giờ nhắc (24 giờ)
        <input
          type="time"
          value={draft.localTime}
          aria-invalid={Boolean(errors.localTime)}
          aria-describedby={errors.localTime ? 'ls-err-time' : undefined}
          onChange={(event) => setDraft({ ...draft, localTime: event.target.value })}
        />
        {errors.localTime && (
          <span id="ls-err-time" className="ls-field-error">
            {errors.localTime}
          </span>
        )}
      </label>
      <fieldset aria-invalid={Boolean(errors.daysOfWeek)}>
        <legend>Ngày nhắc</legend>
        <div className="ls-days">
          {WEEKDAYS.map((day) => (
            <label key={day.value} className="ls-day">
              <input
                type="checkbox"
                checked={draft.daysOfWeek.includes(day.value)}
                onChange={() => toggleDay(day.value)}
              />
              {day.short}
            </label>
          ))}
        </div>
        {errors.daysOfWeek && <span className="ls-field-error">{errors.daysOfWeek}</span>}
      </fieldset>
      <label>
        Kênh gửi
        <select
          value={draft.channel}
          onChange={(event) => setDraft({ ...draft, channel: event.target.value as Channel })}
        >
          {CHANNELS.map((channel) => (
            <option key={channel.value} value={channel.value}>
              {channel.label}
              {availableChannels.includes(channel.value) ? '' : ' (chưa khả dụng)'}
            </option>
          ))}
        </select>
      </label>
      {failure && (
        <p className="ls-error" role="alert">
          Chưa lưu được. {failure}
        </p>
      )}
      <div className="ls-actions">
        <button className="primary-button" type="submit" disabled={saving}>
          {saving ? 'Đang lưu…' : 'Lưu'}
        </button>
        <button className="secondary-button" type="button" onClick={onCancel}>
          Hủy
        </button>
      </div>
    </form>
  );
}
