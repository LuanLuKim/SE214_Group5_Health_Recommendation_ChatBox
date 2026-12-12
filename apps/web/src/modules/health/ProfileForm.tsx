import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { HealthProfile } from '@health/contracts';
import { getProfile, saveProfile } from './health-api';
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
  profileErrors,
  profileProblem,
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
export function ProfileForm() {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [reload, setReload] = useState(0);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<ProfileDraft>(EMPTY_DRAFT);
  const [errors, setErrors] = useState<Partial<Record<ProfileField, string>>>({});
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading' });
    getProfile(controller.signal)
      .then(({ data }) => {
        setState({ status: 'ready', profile: data });
        setDraft(draftFromProfile(data));
        setEditing(!hasProfile(data));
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
    setDraft(draftFromProfile(profile));
    setErrors({});
    setNotice(null);
    setEditing(!hasProfile(profile));
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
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
    try {
      const { data } = await saveProfile(input);
      const fresh = data ?? (await getProfile()).data;
      setState({ status: 'ready', profile: fresh });
      setDraft(draftFromProfile(fresh));
      setEditing(false);
      // Only after the server answered 2xx (NFR-04).
      setNotice({ ok: true, text: 'Đã lưu hồ sơ sức khỏe.' });
    } catch (error) {
      const problem = profileProblem(error);
      setNotice({ ok: false, text: `Chưa lưu được. ${problem.message}`, kind: problem.kind });
    } finally {
      setSaving(false);
    }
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
          <a className="secondary-button" href="#accounts">
            Mở trang tài khoản
          </a>
        )}
        {state.problem.kind === 'error' && (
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
            <a href="#accounts">Mở trang tài khoản</a>
          )}
        </div>
      )}

      {editing ? (
        <form className="hp-form" onSubmit={submit} noValidate>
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
