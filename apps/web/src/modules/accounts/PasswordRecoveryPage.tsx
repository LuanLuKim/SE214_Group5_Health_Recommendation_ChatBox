import { useEffect, useState, type FormEvent } from 'react';
import mailIcon from '../../assets/mail.svg';
import lockIcon from '../../assets/lock.svg';
import eyeIcon from '../../assets/eye.svg';
import { ApiError, requestPasswordRecovery, resetPassword } from '../../lib/api';
import { AuthBrand } from './AuthBrand';
import './auth-flow.css';

function messageFor(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback;
}

function countdown(seconds: number) {
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

export default function PasswordRecoveryPage() {
  const [email, setEmail] = useState('');
  const [requestedEmail, setRequestedEmail] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [stage, setStage] = useState<'email' | 'reset'>('email');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [expiresAt, setExpiresAt] = useState(0);
  const [resendAt, setResendAt] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [resendSeconds, setResendSeconds] = useState(0);
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    if (stage !== 'reset' || completed) return;
    const update = () => {
      const now = Date.now();
      setSecondsLeft(Math.max(0, Math.ceil((expiresAt - now) / 1000)));
      setResendSeconds(Math.max(0, Math.ceil((resendAt - now) / 1000)));
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [stage, completed, expiresAt, resendAt]);

  async function requestCode(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    const requestEmail = email.trim();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const { data } = await requestPasswordRecovery({ email: requestEmail });
      const now = Date.now();
      setRequestedEmail(requestEmail);
      setEmail(requestEmail);
      setStage('reset');
      setCode('');
      setExpiresAt(now + 10 * 60_000);
      setResendAt(now + 60_000);
      setNotice(data.message);
    } catch (requestError) {
      setError(messageFor(requestError, 'Không thể gửi yêu cầu. Vui lòng thử lại.'));
    } finally {
      setBusy(false);
    }
  }

  async function submitReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (code.length !== 6) {
      setError('Mã xác thực phải gồm 6 chữ số.');
      return;
    }
    if (
      new TextEncoder().encode(password).length < 8 ||
      new TextEncoder().encode(password).length > 72
    ) {
      setError('Mật khẩu mới phải dài từ 8 đến 72 byte UTF-8.');
      return;
    }
    if (password !== confirmation) {
      setError('Mật khẩu nhập lại chưa khớp.');
      return;
    }
    setBusy(true);
    try {
      await resetPassword({
        email: requestedEmail ?? email.trim(),
        code,
        newPassword: password,
      });
      setCompleted(true);
      setNotice('Mật khẩu đã được cập nhật. Bạn có thể đăng nhập bằng mật khẩu mới.');
      setPassword('');
      setConfirmation('');
    } catch (requestError) {
      setError(messageFor(requestError, 'Không thể đặt lại mật khẩu. Vui lòng thử lại.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page">
      <main id="main-content" className="auth-main" tabIndex={-1}>
        <section className="auth-card" aria-labelledby="recovery-title">
          <a className="auth-close" href="#login" aria-label="Đóng và về đăng nhập">
            ×
          </a>
          <AuthBrand />
          <h1 className="auth-title" id="recovery-title">
            {completed ? 'Đã đổi mật khẩu' : 'Đặt lại mật khẩu'}
          </h1>
          {stage === 'email' && !completed ? (
            <>
              <p className="auth-subtitle">
                Nhập email để yêu cầu mã xác thực và tạo mật khẩu mới.
              </p>
              <p className="recovery-provider-note">
                Chỉ tài khoản đăng ký bằng email và mật khẩu mới đặt lại mật khẩu tại đây. Nếu bạn
                dùng Google hoặc Facebook, hãy đăng nhập bằng nhà cung cấp đó.
              </p>
              <form className="auth-form recovery-email-form" onSubmit={requestCode}>
                <div className="auth-field">
                  <label htmlFor="recovery-email">Email</label>
                  <div className="auth-input-wrap">
                    <img src={mailIcon} alt="" />
                    <input
                      id="recovery-email"
                      type="email"
                      autoComplete="email"
                      maxLength={254}
                      required
                      value={email}
                      disabled={busy}
                      onChange={(event) => setEmail(event.currentTarget.value)}
                      placeholder="email@vidu.com"
                    />
                  </div>
                </div>
                {error && (
                  <p className="auth-error" role="alert">
                    {error}
                  </p>
                )}
                <button className="auth-submit" type="submit" disabled={busy}>
                  {busy ? 'Đang gửi…' : 'Gửi mã xác thực'}
                </button>
              </form>
            </>
          ) : completed ? (
            <div className="recovery-complete">
              <p className="auth-notice" role="status">
                {notice}
              </p>
              <a className="auth-submit auth-submit-link" href="#login">
                Quay lại đăng nhập
              </a>
            </div>
          ) : (
            <>
              <p className="recovery-recipient">
                Nếu email thuộc tài khoản dùng mật khẩu, mã xác thực sẽ được gửi tới
              </p>
              <p className="recovery-email">{requestedEmail ?? email}</p>
              <p className="recovery-provider-note">
                Tài khoản Google hoặc Facebook không dùng mã đặt lại mật khẩu.{' '}
                <a href="#login">Quay lại đăng nhập</a> bằng nhà cung cấp bạn đã đăng ký.
              </p>
              <form className="auth-form recovery-reset-form" onSubmit={submitReset}>
                <div className="auth-field">
                  <label htmlFor="recovery-code">Mã OTP 6 số</label>
                  <input
                    className="recovery-code-input"
                    id="recovery-code"
                    name="code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    required
                    value={code}
                    onChange={(event) =>
                      setCode(event.currentTarget.value.replace(/\D/g, '').slice(0, 6))
                    }
                    aria-label="Mã xác thực gồm 6 chữ số"
                  />
                  <div className="recovery-code-digits" aria-hidden="true">
                    {Array.from({ length: 6 }, (_, index) => (
                      <span
                        key={index}
                        className={index === Math.min(code.length, 5) ? 'is-current' : ''}
                      >
                        {code[index] ?? ''}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="auth-field">
                  <label htmlFor="recovery-password">Mật khẩu mới</label>
                  <div className="auth-input-wrap">
                    <img src={lockIcon} alt="" />
                    <input
                      id="recovery-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={password}
                      onChange={(event) => setPassword(event.currentTarget.value)}
                      placeholder="Từ 8 đến 72 ký tự"
                    />
                    <button
                      className="auth-password-toggle"
                      type="button"
                      aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      onClick={() => setShowPassword((value) => !value)}
                    >
                      <img src={eyeIcon} alt="" />
                    </button>
                  </div>
                  <span className="auth-hint">Từ 8 đến 72 byte UTF-8</span>
                </div>
                <div className="auth-field">
                  <label htmlFor="recovery-confirmation">Nhập lại mật khẩu mới</label>
                  <div className="auth-input-wrap">
                    <img src={lockIcon} alt="" />
                    <input
                      id="recovery-confirmation"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={confirmation}
                      onChange={(event) => setConfirmation(event.currentTarget.value)}
                    />
                  </div>
                </div>
                {notice && (
                  <p className="auth-notice" role="status">
                    {notice}
                  </p>
                )}
                {error && (
                  <p className="auth-error" role="alert">
                    {error}
                  </p>
                )}
                {secondsLeft === 0 && (
                  <p className="auth-error" role="alert">
                    Mã xác thực đã hết hạn. Hãy gửi mã mới.
                  </p>
                )}
                <button className="auth-submit" type="submit" disabled={busy || secondsLeft === 0}>
                  {busy ? 'Đang cập nhật…' : 'Đặt lại mật khẩu'}
                </button>
              </form>
              <button
                className="recovery-resend"
                type="button"
                disabled={busy || resendSeconds > 0}
                onClick={() => void requestCode()}
              >
                {resendSeconds > 0 ? `Gửi lại mã (${resendSeconds}s)` : 'Gửi lại mã'}
              </button>
              {secondsLeft > 0 && (
                <p className="recovery-expiry">
                  Mã xác thực có hiệu lực trong {countdown(secondsLeft)}
                </p>
              )}
              <button
                className="auth-text-button recovery-back"
                type="button"
                onClick={() => setStage('email')}
              >
                Đổi email
              </button>
            </>
          )}
          {stage === 'email' && !completed && (
            <a className="auth-account-link recovery-back-link" href="#login">
              ←　Quay lại đăng nhập
            </a>
          )}
        </section>
      </main>
    </div>
  );
}
