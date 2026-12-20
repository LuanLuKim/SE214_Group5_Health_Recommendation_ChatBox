import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { HealthProfile } from '@health/contracts';
import { getProfile, loadOwnerId, saveProfileSafely } from './health-api';
import { clearUnsavedProfileDraft, draftEpoch, recallDraft, rememberDraft } from './profile-draft';
import { Recovery } from './Recovery';
import {
  BMI_FALLBACK_NOTE,
  EMPTY_DRAFT,
  FIELD_ORDER,
  SEX_OPTIONS,
  draftFromProfile,
  formatBmi,
  formatDate,
  formatMeasure,
  hasProfile,
  isDirty,
  profileErrors,
  profileProblem,
  SAVE_UNSURE_MESSAGE,
  saveFailedText,
  sexLabel,
  toInput,
  type ProfileDraft,
  type ProfileField,
  type ProfileProblemKind,
} from './profile-form';

type State =
  | { status: 'loading' }
  | { status: 'failed'; problem: { kind: ProfileProblemKind; message: string } }
  | { status: 'ready'; profile: HealthProfile };

type Notice = { ok: boolean; text: string; kind?: ProfileProblemKind };

/** UC-04: health profile form and BMI. A new account sees an empty form and no BMI (A2). */
export function ProfileForm({ onSaved }: { onSaved?: () => void } = {}) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [reload, setReload] = useState(0);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<ProfileDraft>(EMPTY_DRAFT);
  const [errors, setErrors] = useState<Partial<Record<ProfileField, string>>>({});
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  // Who is signed in (null = unknown) and which clear this form opened under; see profile-draft.ts.
  const ownerRef = useRef<string | null>(null);
  const epochRef = useRef(draftEpoch());

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading' });
    Promise.all([getProfile(controller.signal), loadOwnerId(controller.signal)])
      .then(([{ data }, owner]) => {
        ownerRef.current = owner;
        setState({ status: 'ready', profile: data });
        // Typed but never saved (the session ended mid-edit, or the user left): offer it back,
        // but only to the account that typed it.
        const unsaved = recallDraft(data, owner);
        setDraft(unsaved ?? draftFromProfile(data));
        setEditing(unsaved !== null || !hasProfile(data));
        if (unsaved)
          setNotice({
            ok: true,
            text: 'Đã khôi phục các giá trị bạn nhập dở lần trước. Kiểm tra rồi bấm “Lưu hồ sơ”.',
          });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          setState({ status: 'failed', problem: profileProblem(error) });
      });
    return () => controller.abort();
  }, [reload]);

  const startEditing = useCallback((profile: HealthProfile) => {
    setDraft(draftFromProfile(profile));
    setErrors({});
    setNotice(null);
    setEditing(true);
  }, []);

  /** A5: leave without saving; the saved values stay exactly as they were. */
  const cancel = useCallback((profile: HealthProfile) => {
    clearUnsavedProfileDraft();
    epochRef.current = draftEpoch();
    setDraft(draftFromProfile(profile));
    setErrors({});
    setNotice(null);
    setEditing(!hasProfile(profile));
  }, []);

  const [slow, setSlow] = useState(false);
  const profileNow = state.status === 'ready' ? state.profile : null;
  const dirty = profileNow !== null && editing && isDirty(draft, profileNow);

  // Keep the newest values where the unmount cleanup can read them.
  const latest = useRef({ dirty, draft, profile: profileNow });
  latest.current = { dirty, draft, profile: profileNow };
  useEffect(
    () => () => {
      const { dirty: unsaved, draft: typed, profile } = latest.current;
      if (unsaved && profile)
        rememberDraft(typed, profile, ownerRef.current, { epoch: epochRef.current });
    },
    [],
  );

  // Closing or reloading the tab would drop unsaved values and could cut a save short.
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
    const found = profileErrors(draft);
    setErrors(found);
    const first = FIELD_ORDER.find((field) => found[field]);
    if (first) {
      setNotice(null);
      document.getElementById(`hp-${first}`)?.focus();
      return;
    }
    const input = toInput(draft);
    if (!input) return;
    setSaving(true);
    setNotice(null);
    const finish = (fresh: HealthProfile) => {
      clearUnsavedProfileDraft();
      epochRef.current = draftEpoch();
      setState({ status: 'ready', profile: fresh });
      setDraft(draftFromProfile(fresh));
      setErrors({});
      setEditing(false);
      // Only after the server confirmed it (NFR-04).
      setNotice({ ok: true, text: 'Đã lưu hồ sơ sức khỏe.' });
      onSaved?.();
    };
    try {
      const outcome = await saveProfileSafely(input);
      if (outcome.kind === 'saved') finish(outcome.profile);
      else if (outcome.kind === 'unsure')
        setNotice({ ok: false, text: SAVE_UNSURE_MESSAGE, kind: 'timeout' });
      else
        setNotice({ ok: false, text: saveFailedText(outcome.problem), kind: outcome.problem.kind });
    } finally {
      setSaving(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void save();
  };

  if (state.status === 'loading')
    return (
      <p className="hp-muted" role="status">
        Đang tải hồ sơ sức khỏe…
      </p>
    );

  if (state.status === 'failed')
    return (
      <div className="hp-problem" role="alert">
        <p>{state.problem.message}</p>
        {(state.problem.kind === 'login' || state.problem.kind === 'consent') && (
          <Recovery kind={state.problem.kind} onRetry={() => setReload((value) => value + 1)} />
        )}
        {(state.problem.kind === 'error' || state.problem.kind === 'timeout') && (
          <button
            className="secondary-button"
            type="button"
            onClick={() => setReload((value) => value + 1)}
          >
            Thử lại
          </button>
        )}
      </div>
    );

  const { profile } = state;

  return (
    <section className="hp-card" aria-labelledby="hp-title">
      <div className="hp-head">
        <h2 id="hp-title">Hồ sơ sức khỏe</h2>
        {!editing && (
          <button className="secondary-button" type="button" onClick={() => startEditing(profile)}>
            Sửa hồ sơ
          </button>
        )}
      </div>

      {notice && (
        <div
          className={notice.ok ? 'hp-notice hp-ok' : 'hp-notice hp-error'}
          role={notice.ok ? 'status' : 'alert'}
        >
          <p>{notice.text}</p>
          {(notice.kind === 'login' || notice.kind === 'consent') && (
            <Recovery kind={notice.kind} onRetry={() => void save()} disabled={saving} />
          )}
        </div>
      )}

      {editing ? (
        <form className="hp-form" onSubmit={submit} noValidate aria-busy={saving}>
          <fieldset className="hp-fieldset" disabled={saving}>
            {!hasProfile(profile) && (
              <p className="hp-muted">
                Bạn chưa có hồ sơ. Nhập thông tin bên dưới để xem chỉ số BMI.
              </p>
            )}
            <div className="hp-grid">
              <TextField
                id="hp-heightCm"
                label="Chiều cao (cm)"
                value={draft.heightCm}
                error={errors.heightCm}
                hint="Từ 50 đến 250"
                onChange={(value) => setDraft({ ...draft, heightCm: value })}
              />
              <TextField
                id="hp-weightKg"
                label="Cân nặng (kg)"
                value={draft.weightKg}
                error={errors.weightKg}
                hint="Từ 20 đến 300"
                onChange={(value) => setDraft({ ...draft, weightKg: value })}
              />
              <TextField
                id="hp-age"
                label="Tuổi (năm)"
                value={draft.age}
                error={errors.age}
                hint="Từ 18 đến 120"
                inputMode="numeric"
                onChange={(value) => setDraft({ ...draft, age: value })}
              />
              <div className="hp-field">
                <label htmlFor="hp-sex">Giới tính</label>
                <select
                  id="hp-sex"
                  value={draft.sex}
                  aria-invalid={errors.sex ? true : undefined}
                  aria-describedby={errors.sex ? 'hp-sex-error' : undefined}
                  onChange={(event) =>
                    setDraft({ ...draft, sex: event.target.value as ProfileDraft['sex'] })
                  }
                >
                  <option value="">Chọn giới tính</option>
                  {SEX_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                {errors.sex && (
                  <span id="hp-sex-error" className="hp-field-error">
                    {errors.sex}
                  </span>
                )}
              </div>
            </div>
            <div className="hp-field">
              <label htmlFor="hp-foodAllergies">Dị ứng thực phẩm (không bắt buộc)</label>
              <input
                id="hp-foodAllergies"
                type="text"
                autoComplete="off"
                value={draft.foodAllergies}
                placeholder="Ví dụ: đậu phộng, hải sản"
                aria-invalid={errors.foodAllergies ? true : undefined}
                aria-describedby={
                  errors.foodAllergies ? 'hp-foodAllergies-error' : 'hp-foodAllergies-hint'
                }
                onChange={(event) => setDraft({ ...draft, foodAllergies: event.target.value })}
              />
              {errors.foodAllergies ? (
                <span id="hp-foodAllergies-error" className="hp-field-error">
                  {errors.foodAllergies}
                </span>
              ) : (
                <span id="hp-foodAllergies-hint" className="hp-hint">
                  Ngăn cách bằng dấu phẩy. Tối đa 20 mục.
                </span>
              )}
            </div>
            <p className="hp-hint">
              Lưu hồ sơ cũng ghi cân nặng này vào chỉ số theo dõi của hôm nay.
            </p>
            <div className="hp-actions">
              <button className="primary-button" type="submit" disabled={saving}>
                {saving ? 'Đang lưu…' : 'Lưu hồ sơ'}
              </button>
              <button
                className="secondary-button"
                type="button"
                disabled={saving}
                onClick={() => cancel(profile)}
              >
                Hủy
              </button>
            </div>
            {saving && slow && (
              <p className="hp-hint" role="status">
                Máy chủ đang phản hồi chậm. Vui lòng đợi, đừng đóng trang.
              </p>
            )}
          </fieldset>
        </form>
      ) : (
        <>
          <div className="hp-bmi">
            <span className="hp-label">Chỉ số BMI</span>
            <p className="hp-bmi-value">
              <strong>{formatBmi(profile.bmi)}</strong>
              {profile.bmi !== null && <span> kg/m²</span>}
            </p>
            <p className="hp-muted">
              {profile.bmi === null
                ? 'Chưa đủ chiều cao và cân nặng để tính BMI.'
                : (profile.bmiNote ?? BMI_FALLBACK_NOTE)}
            </p>
          </div>
          <dl className="hp-facts">
            <div>
              <dt>Chiều cao</dt>
              <dd>{formatMeasure(profile.heightCm, 'cm')}</dd>
            </div>
            <div>
              <dt>Cân nặng</dt>
              <dd>
                {formatMeasure(profile.weightKg, 'kg')}
                {profile.weightRecordedOn && (
                  <small> ghi ngày {formatDate(profile.weightRecordedOn)}</small>
                )}
              </dd>
            </div>
            <div>
              <dt>Tuổi</dt>
              <dd>{profile.age === null ? '—' : `${profile.age} tuổi`}</dd>
            </div>
            <div>
              <dt>Giới tính</dt>
              <dd>{sexLabel(profile.sex)}</dd>
            </div>
            <div>
              <dt>Dị ứng thực phẩm</dt>
              <dd>
                {profile.foodAllergies.length > 0
                  ? profile.foodAllergies.join(', ')
                  : 'Không khai báo'}
              </dd>
            </div>
          </dl>
        </>
      )}
    </section>
  );
}

function TextField(props: {
  id: string;
  label: string;
  value: string;
  error: string | undefined;
  hint: string;
  inputMode?: 'numeric' | 'decimal';
  onChange: (value: string) => void;
}) {
  return (
    <div className="hp-field">
      <label htmlFor={props.id}>{props.label}</label>
      <input
        id={props.id}
        type="text"
        inputMode={props.inputMode ?? 'decimal'}
        autoComplete="off"
        value={props.value}
        aria-invalid={props.error ? true : undefined}
        aria-describedby={props.error ? `${props.id}-error` : `${props.id}-hint`}
        onChange={(event) => props.onChange(event.target.value)}
      />
      {props.error ? (
        <span id={`${props.id}-error`} className="hp-field-error">
          {props.error}
        </span>
      ) : (
        <span id={`${props.id}-hint`} className="hp-hint">
          {props.hint}
        </span>
      )}
    </div>
  );
}
