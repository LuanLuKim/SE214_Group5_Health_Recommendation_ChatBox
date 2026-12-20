import { useState, type FormEvent } from 'react';
import mailIcon from '../../assets/mail.svg';
import lockIcon from '../../assets/lock.svg';
import eyeIcon from '../../assets/eye.svg';
import { ApiError, getAccountSession, login, type AccountSession } from '../../lib/api';
import { AuthBrand } from './AuthBrand';
import { OAuthAccess } from './OAuthAccess';
import './auth-flow.css';

export default function LoginPage({
  onAuthenticated,
  initialMessage,
  promptMessage,
}: {
  onAuthenticated: (session: AccountSession) => void;
  initialMessage?: string;
  promptMessage?: string;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(initialMessage ?? '');
  const [providerBusy, setProviderBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (providerBusy || submitting) return;
    setError('');
    setSubmitting(true);
    try {
      await login({ email: email.trim(), password });
      const { data } = await getAccountSession();
      onAuthenticated(data);
    } catch (requestError) {
      setError(
        requestError instanceof ApiError
          ? requestError.message
          : 'Không thể đăng nhập. Vui lòng thử lại.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-page auth-page-login">
      <main id="main-content" className="auth-main" tabIndex={-1}>
        <section className="auth-card auth-login-card" aria-labelledby="login-title">
          <AuthBrand />
          <h1 className="auth-title" id="login-title">
            Đăng nhập
          </h1>
          <p className="auth-subtitle">Chào mừng bạn trở lại với Sức khỏe AI</p>

          {promptMessage && (
            <div className="auth-gate-notice" role="status">
              <p>{promptMessage}</p>
              <div className="auth-gate-links">
                <a href="#home">← Về trang chủ</a>
                <a href="#knowledge">Tra cứu kiến thức</a>
              </div>
            </div>
          )}

          <OAuthAccess
            mode="login"
            disabled={submitting}
            onBusyChange={setProviderBusy}
            onAuthenticated={onAuthenticated}
          />
          <div className="auth-divider">
            <span />
            <p>hoặc đăng nhập bằng email</p>
            <span />
          </div>

          <form inert={providerBusy} className="auth-form auth-login-form" onSubmit={submit}>
            <div className="auth-field">
              <label htmlFor="login-email">Email</label>
              <div className="auth-input-wrap">
                <img src={mailIcon} alt="" />
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  maxLength={254}
                  required
                  value={email}
                  onChange={(event) => setEmail(event.currentTarget.value)}
                  placeholder="email@vidu.com"
                />
              </div>
            </div>

            <div className="auth-field">
              <label htmlFor="login-password">Mật khẩu</label>
              <div className="auth-input-wrap">
                <img src={lockIcon} alt="" />
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.currentTarget.value)}
                  placeholder="Nhập mật khẩu"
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
              <a className="auth-forgot-link" href="#forgot-password">
                Quên mật khẩu?
              </a>
            </div>

            {error && (
              <p className="auth-error" role="alert">
                {error}
              </p>
            )}
            <button
              className="auth-submit auth-login-submit"
              type="submit"
              disabled={submitting || providerBusy}
            >
              {submitting ? 'Đang đăng nhập…' : 'Đăng nhập'}
            </button>
          </form>

          <p className="auth-account-link">
            Chưa có tài khoản? <a href="#register">Đăng ký ngay</a>
          </p>
        </section>
      </main>
    </div>
  );
}
