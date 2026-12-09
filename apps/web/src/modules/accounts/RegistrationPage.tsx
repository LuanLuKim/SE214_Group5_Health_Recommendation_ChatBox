import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import healthPlusIcon from '../../assets/health-plus.svg';
import eyeIcon from '../../assets/eye.svg';
import checkIcon from '../../assets/check.svg';
import lockIcon from '../../assets/lock.svg';
import mailIcon from '../../assets/mail.svg';
import closeIcon from '../../assets/close.svg';
import {
  ApiError,
  getCurrentTerms,
  resendRegistrationCode,
  startEmailRegistration,
  type TermsDocument,
  verifyEmailRegistration,
} from '../../lib/api';
import {
  registrationConsent,
  validateRegistration,
  type RegistrationConsentValues,
  type RegistrationErrors,
  type RegistrationValues,
} from './registration-validation';

const initialValues: RegistrationValues = {
  displayName: '',
  email: '',
  password: '',
  passwordConfirmation: '',
};

const initialConsent: RegistrationConsentValues = {
  adultConfirmed: false,
  termsAccepted: false,
  healthDataProcessingAccepted: false,
  nonDiagnosticAcknowledged: false,
};

function formatRemaining(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
}

function errorMessage(error: unknown, fallback: string) {
  if (error instanceof ApiError) return error.message;
  return fallback;
}

function formatTermsDate(date: string) {
  const parsed = new Date(`${date}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return new Intl.DateTimeFormat('vi-VN').format(parsed);
}

function RegistrationBrand() {
  return (
    <div className="registration-brand" aria-label="Sức khỏe AI">
      <span className="registration-brand-mark">
        <img src={healthPlusIcon} alt="" />
      </span>
      <span>Sức khỏe AI</span>
    </div>
  );
}

function ConsentCheckbox({
  checked,
  onChange,
  label,
  children,
  id,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  children: ReactNode;
  id: string;
}) {
  return (
    <div className="registration-consent">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.currentTarget.checked)}
        aria-label={label}
      />
      <label className="registration-checkbox" htmlFor={id} aria-hidden="true">
        {checked && <img src={checkIcon} alt="" />}
      </label>
      <label className="registration-consent-copy" htmlFor={id}>
        {children}
      </label>
    </div>
  );
}

export default function RegistrationPage() {
  const [values, setValues] = useState(initialValues);
  const [consent, setConsent] = useState(initialConsent);
  const [errors, setErrors] = useState<RegistrationErrors>({});
  const [requestError, setRequestError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [showOtp, setShowOtp] = useState(false);
  const [showTerms, setShowTerms] = useState(false);
  const [terms, setTerms] = useState<TermsDocument | null>(null);
  const [termsLoading, setTermsLoading] = useState(true);
  const [termsError, setTermsError] = useState('');
  const [termsReload, setTermsReload] = useState(0);
  const [pendingEmail, setPendingEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [expiresAt, setExpiresAt] = useState(0);
  const [expiryKnown, setExpiryKnown] = useState(false);
  const [resendAt, setResendAt] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [resendSeconds, setResendSeconds] = useState(0);
  const [otpError, setOtpError] = useState('');
  const [success, setSuccess] = useState(false);
  const otpInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    setTerms(null);
    setTermsLoading(true);
    setTermsError('');
    getCurrentTerms(controller.signal)
      .then(({ data }) => setTerms(data))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setTermsError(errorMessage(error, 'Không thể tải điều khoản. Vui lòng thử lại.'));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setTermsLoading(false);
      });

    return () => controller.abort();
  }, [termsReload]);

  useEffect(() => {
    if (!showOtp) return;
    otpInput.current?.focus();
    if (!expiryKnown) return;
    const updateCountdowns = () => {
      const now = Date.now();
      setSecondsLeft(Math.max(0, Math.ceil((expiresAt - now) / 1000)));
      setResendSeconds(Math.max(0, Math.ceil((resendAt - now) / 1000)));
    };
    updateCountdowns();
    const timer = window.setInterval(updateCountdowns, 1000);
    return () => window.clearInterval(timer);
  }, [showOtp, expiryKnown, expiresAt, resendAt]);

  useEffect(() => {
    if (!showOtp && !showTerms) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowOtp(false);
        setShowTerms(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [showOtp, showTerms]);

  function updateField(field: keyof RegistrationValues, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => {
      const next = { ...current };
      delete next[field];
      return next;
    });
    setRequestError('');
  }

  function updateConsent(field: keyof RegistrationConsentValues, checked: boolean) {
    setConsent((current) => ({ ...current, [field]: checked }));
    setErrors((current) => {
      const next = { ...current };
      delete next.consent;
      return next;
    });
  }

  async function submitRegistration(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRequestError('');
    if (!terms) {
      setRequestError('Cần tải được điều khoản hiện hành trước khi đăng ký.');
      return;
    }
    const validationErrors = validateRegistration(values, consent);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;

    setSubmitting(true);
    try {
      const { data } = await startEmailRegistration({
        displayName: values.displayName.trim(),
        email: values.email.trim(),
        password: values.password,
        consent: registrationConsent(consent, terms.version),
      });
      const now = Date.now();
      const expiration = new Date(data.expiresAt).getTime();
      setPendingEmail(data.email);
      setExpiresAt(expiration);
      setExpiryKnown(true);
      setResendAt(now + 60_000);
      setSecondsLeft(Math.max(0, Math.ceil((expiration - now) / 1000)));
      setResendSeconds(60);
      setValues((current) => ({ ...current, password: '', passwordConfirmation: '' }));
      setOtp('');
      setOtpError('');
      setShowOtp(true);
    } catch (error) {
      if (error instanceof ApiError && error.code === 'TERMS_VERSION_INVALID') {
        setConsent(initialConsent);
        setTerms(null);
        setRequestError(
          'Điều khoản vừa được cập nhật. Hãy tải lại và xác nhận đồng ý phiên bản mới.',
        );
        setTermsReload((current) => current + 1);
      } else if (error instanceof ApiError && error.code === 'REGISTRATION_ALREADY_PENDING') {
        setPendingEmail(values.email.trim());
        setOtp('');
        setOtpError('Email đang chờ xác thực. Nhập mã đã nhận hoặc gửi lại mã.');
        setExpiryKnown(false);
        setExpiresAt(0);
        setResendAt(0);
        setSecondsLeft(0);
        setResendSeconds(0);
        setShowOtp(true);
      } else {
        setRequestError(errorMessage(error, 'Không thể kết nối máy chủ. Vui lòng thử lại.'));
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function resendCode() {
    setOtpError('');
    setSubmitting(true);
    try {
      const { data } = await resendRegistrationCode({ email: pendingEmail });
      const now = Date.now();
      const expiration = new Date(data.expiresAt).getTime();
      setExpiresAt(expiration);
      setExpiryKnown(true);
      setResendAt(now + 60_000);
      setSecondsLeft(Math.max(0, Math.ceil((expiration - now) / 1000)));
      setResendSeconds(60);
      setOtp('');
    } catch (error) {
      setOtpError(errorMessage(error, 'Không thể gửi lại mã. Vui lòng thử lại.'));
    } finally {
      setSubmitting(false);
    }
  }

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setOtpError('');
    if (!/^\d{6}$/.test(otp)) {
      setOtpError('Vui lòng nhập đủ 6 chữ số.');
      return;
    }
    setSubmitting(true);
    try {
      await verifyEmailRegistration({ email: pendingEmail, code: otp });
      setShowOtp(false);
      setSuccess(true);
    } catch (error) {
      setOtpError(errorMessage(error, 'Không thể xác thực mã. Vui lòng thử lại.'));
    } finally {
      setSubmitting(false);
    }
  }

  function changeEmail() {
    setShowOtp(false);
    setPendingEmail('');
    setOtp('');
    setOtpError('');
    setExpiryKnown(false);
  }

  return (
    <div className="registration-page">
      <div className="registration-step">01 / TẠO TÀI KHOẢN</div>
      {success && (
        <div className="registration-success" role="status">
          Đăng ký thành công! Vui lòng đăng nhập
        </div>
      )}
      <main className="registration-main" id="registration-content" tabIndex={-1}>
        <section className="registration-card" aria-labelledby="registration-title">
          <RegistrationBrand />
          <h1 className="registration-title" id="registration-title">
            Tạo tài khoản mới
          </h1>
          <p className="registration-subtitle">Đồng hành xây dựng lối sống lành mạnh</p>

          <form className="registration-form" onSubmit={submitRegistration} noValidate>
            <div className="registration-field">
              <label htmlFor="registration-name">Họ và tên</label>
              <input
                id="registration-name"
                name="displayName"
                autoComplete="name"
                maxLength={100}
                value={values.displayName}
                onChange={(event) => updateField('displayName', event.currentTarget.value)}
                aria-invalid={Boolean(errors.displayName)}
                aria-describedby={errors.displayName ? 'registration-name-error' : undefined}
                placeholder="Nguyễn Văn A"
              />
              {errors.displayName && (
                <span className="registration-field-error" id="registration-name-error">
                  {errors.displayName}
                </span>
              )}
            </div>

            <div className="registration-field">
              <label htmlFor="registration-email">Email</label>
              <input
                id="registration-email"
                name="email"
                type="email"
                autoComplete="email"
                maxLength={254}
                value={values.email}
                onChange={(event) => updateField('email', event.currentTarget.value)}
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? 'registration-email-error' : undefined}
                placeholder="email@vidu.com"
              />
              {errors.email && (
                <span className="registration-field-error" id="registration-email-error">
                  {errors.email}
                </span>
              )}
            </div>

            <div className="registration-field registration-password-field">
              <label htmlFor="registration-password">Mật khẩu</label>
              <div className="registration-password-input">
                <input
                  id="registration-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={values.password}
                  onChange={(event) => updateField('password', event.currentTarget.value)}
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={
                    errors.password ? 'registration-password-error' : 'registration-password-hint'
                  }
                  placeholder="••••••••••••"
                />
                <button
                  className="registration-password-toggle"
                  type="button"
                  onClick={() => setShowPassword((current) => !current)}
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                >
                  <img src={eyeIcon} alt="" />
                </button>
              </div>
              <span className="registration-hint" id="registration-password-hint">
                Từ 8 đến 72 ký tự
              </span>
              {errors.password && (
                <span className="registration-field-error" id="registration-password-error">
                  {errors.password}
                </span>
              )}
            </div>

            <div className="registration-field">
              <label htmlFor="registration-password-confirmation">Xác nhận mật khẩu</label>
              <div className="registration-password-input">
                <input
                  id="registration-password-confirmation"
                  name="passwordConfirmation"
                  type={showConfirmation ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={values.passwordConfirmation}
                  onChange={(event) =>
                    updateField('passwordConfirmation', event.currentTarget.value)
                  }
                  aria-invalid={Boolean(errors.passwordConfirmation)}
                  aria-describedby={
                    errors.passwordConfirmation ? 'registration-confirmation-error' : undefined
                  }
                  placeholder="••••••••••••"
                />
                <button
                  className="registration-password-toggle"
                  type="button"
                  onClick={() => setShowConfirmation((current) => !current)}
                  aria-label={showConfirmation ? 'Ẩn mật khẩu xác nhận' : 'Hiện mật khẩu xác nhận'}
                >
                  <img src={eyeIcon} alt="" />
                </button>
              </div>
              {errors.passwordConfirmation && (
                <span className="registration-field-error" id="registration-confirmation-error">
                  {errors.passwordConfirmation}
                </span>
              )}
            </div>

            <div className="registration-consents">
              <ConsentCheckbox
                id="registration-adult"
                label="Xác nhận đã đủ 18 tuổi"
                checked={consent.adultConfirmed}
                onChange={(checked) => updateConsent('adultConfirmed', checked)}
              >
                Tôi xác nhận từ đủ 18 tuổi trở lên (bắt buộc)
              </ConsentCheckbox>

              <div className="registration-terms-choice">
                <div className="registration-consent">
                  <input
                    id="registration-terms"
                    type="checkbox"
                    checked={consent.termsAccepted && consent.healthDataProcessingAccepted}
                    disabled={!terms}
                    onChange={(event) => {
                      updateConsent('termsAccepted', event.currentTarget.checked);
                      updateConsent('healthDataProcessingAccepted', event.currentTarget.checked);
                    }}
                    aria-label="Đồng ý điều khoản và xử lý dữ liệu sức khỏe"
                  />
                  <label
                    className="registration-checkbox"
                    htmlFor="registration-terms"
                    aria-hidden="true"
                  >
                    {consent.termsAccepted && consent.healthDataProcessingAccepted && (
                      <img src={checkIcon} alt="" />
                    )}
                  </label>
                  <span className="registration-consent-copy">
                    Tôi đồng ý với{' '}
                    <a
                      className="registration-inline-link"
                      href="#terms"
                      onClick={(event) => {
                        event.preventDefault();
                        setShowTerms(true);
                      }}
                    >
                      Điều khoản dịch vụ và Chính sách xử lý dữ liệu sức khỏe cá nhân
                    </a>
                  </span>
                </div>
                <button
                  className="registration-read-terms"
                  type="button"
                  onClick={() => setShowTerms(true)}
                >
                  Xem nội dung Điều khoản &amp; Chính sách →
                </button>
                {termsLoading && (
                  <p className="registration-hint" role="status">
                    Đang tải điều khoản hiện hành…
                  </p>
                )}
                {termsError && (
                  <p className="registration-field-error" role="alert">
                    {termsError}{' '}
                    <button
                      type="button"
                      className="registration-inline-link"
                      onClick={() => setTermsReload((current) => current + 1)}
                    >
                      Thử lại
                    </button>
                  </p>
                )}
              </div>

              <ConsentCheckbox
                id="registration-nondiagnostic"
                label="Xác nhận đã hiểu trợ lý AI không thay thế chẩn đoán y khoa"
                checked={consent.nonDiagnosticAcknowledged}
                onChange={(checked) => updateConsent('nonDiagnosticAcknowledged', checked)}
              >
                Tôi hiểu rằng trợ lý AI chỉ mang tính tham khảo lối sống, không thay thế chẩn đoán y
                khoa
              </ConsentCheckbox>
              {errors.consent && (
                <p className="registration-field-error registration-consent-error" role="alert">
                  {errors.consent}
                </p>
              )}
            </div>

            {requestError && (
              <p className="registration-request-error" role="alert">
                {requestError}
              </p>
            )}
            {pendingEmail && !showOtp && !success && (
              <div className="registration-pending" role="status">
                Mã xác thực đã gửi đến {pendingEmail}.
                <button type="button" onClick={() => setShowOtp(true)}>
                  Tiếp tục xác thực
                </button>
              </div>
            )}
            <button className="registration-submit" type="submit" disabled={submitting || !terms}>
              {submitting ? 'Đang gửi...' : 'Đăng ký tài khoản'}
            </button>
          </form>

          <p className="registration-login-link">
            Đã có tài khoản? <a href="#login">Đăng nhập</a>
          </p>

          <div className="registration-secure-note">
            <img src={lockIcon} alt="" />
            <span>Dữ liệu sức khỏe của bạn luôn được bảo vệ.</span>
          </div>
        </section>
      </main>

      <footer className="registration-footer">
        <div className="registration-footer-inner">
          <div>
            <RegistrationBrand />
            <p className="registration-footer-team">SE214 · NHÓM 5</p>
          </div>
          <div className="registration-footer-copy">
            <p>Thông tin hỗ trợ tham khảo lối sống, không thay thế chẩn đoán y khoa.</p>
            <p>© Trợ lý Sức khỏe AI · Đồng hành cùng bạn mỗi ngày.</p>
          </div>
        </div>
      </footer>

      {showOtp && (
        <div
          className="registration-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowOtp(false);
          }}
        >
          <section
            className="registration-modal registration-otp-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="registration-otp-title"
          >
            <button
              className="registration-modal-close"
              type="button"
              aria-label="Đóng xác thực email"
              onClick={() => setShowOtp(false)}
            >
              <img src={closeIcon} alt="" />
            </button>
            <div className="registration-modal-icon">
              <img src={mailIcon} alt="" />
            </div>
            <h2 id="registration-otp-title">Xác thực địa chỉ Email</h2>
            <p className="registration-otp-description">
              Mã xác thực đã gửi tới {pendingEmail}
              {expiryKnown
                ? ` (hiệu lực trong ${formatRemaining(secondsLeft)})`
                : '. Nhập mã đã nhận hoặc gửi lại nếu cần.'}
            </p>
            <form onSubmit={verifyCode}>
              <input
                ref={otpInput}
                className="registration-otp-input"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={otp}
                onChange={(event) => {
                  setOtp(event.currentTarget.value.replace(/\D/g, '').slice(0, 6));
                  setOtpError('');
                }}
                aria-label="Mã xác thực gồm 6 chữ số"
                aria-invalid={Boolean(otpError)}
                placeholder="— — — — — —"
              />
              <div
                className="registration-otp-digits"
                aria-hidden="true"
                onClick={() => otpInput.current?.focus()}
              >
                {Array.from({ length: 6 }, (_, index) => (
                  <span className={index === otp.length ? 'active' : ''} key={index}>
                    {otp[index] ?? '—'}
                  </span>
                ))}
              </div>
              {otpError && (
                <p className="registration-field-error" role="alert">
                  {otpError}
                </p>
              )}
              <button
                className="registration-resend"
                type="button"
                onClick={resendCode}
                disabled={resendSeconds > 0 || submitting}
              >
                {resendSeconds > 0 ? `Gửi lại mã (${resendSeconds}s)` : 'Gửi lại mã'}
              </button>
              {expiryKnown && secondsLeft === 0 && (
                <p className="registration-otp-expired" role="status">
                  Mã xác thực đã hết hạn. Hãy gửi lại mã để tiếp tục.
                </p>
              )}
              <button
                className="registration-submit registration-otp-submit"
                type="submit"
                disabled={submitting || (expiryKnown && secondsLeft === 0)}
              >
                {submitting ? 'Đang xác thực...' : 'Xác nhận mã'}
              </button>
            </form>
            <button className="registration-change-email" type="button" onClick={changeEmail}>
              Thay đổi địa chỉ email
            </button>
          </section>
        </div>
      )}

      {showTerms && (
        <div
          className="registration-overlay registration-terms-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowTerms(false);
          }}
        >
          <section
            className="registration-modal registration-terms-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="registration-terms-title"
          >
            <div className="registration-terms-header">
              <p>SỨC KHỎE AI · ĐIỀU KHOẢN</p>
              <button type="button" onClick={() => setShowTerms(false)}>
                Đóng
              </button>
            </div>
            <h2 id="registration-terms-title">{terms?.title ?? 'Điều khoản và quyền riêng tư'}</h2>
            {terms ? (
              <>
                <p className="registration-terms-version">
                  Phiên bản {terms.version} · Có hiệu lực từ {formatTermsDate(terms.effectiveDate)}
                </p>
                <div className="registration-terms-sections">
                  {terms.sections.map((section) => (
                    <article key={section.heading}>
                      <h3>{section.heading}</h3>
                      <p>{section.content}</p>
                    </article>
                  ))}
                </div>
                <p className="registration-terms-warning">{terms.notice}</p>
              </>
            ) : (
              <div role={termsError ? 'alert' : 'status'}>
                <p>{termsError || 'Đang tải điều khoản hiện hành…'}</p>
                {termsError && (
                  <button
                    type="button"
                    className="registration-inline-link"
                    onClick={() => setTermsReload((current) => current + 1)}
                  >
                    Thử tải lại
                  </button>
                )}
              </div>
            )}
            <button
              className="registration-terms-done"
              type="button"
              onClick={() => setShowTerms(false)}
            >
              Đã đọc, đóng
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
