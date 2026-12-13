import { useEffect, useRef, useState, type FormEvent } from 'react';
import mailIcon from '../../assets/mail.svg';
import lockIcon from '../../assets/lock.svg';
import eyeIcon from '../../assets/eye.svg';
import googleIcon from '../../assets/oauth-google.svg';
import facebookIcon from '../../assets/oauth-facebook.svg';
import {
  ApiError,
  getAccountSession,
  getOAuthClientConfiguration,
  login,
  oauthSignIn,
  type AccountSession,
  type OAuthClientConfiguration,
  type OAuthProvider,
  type RegistrationConsent,
} from '../../lib/api';
import { AuthBrand } from './AuthBrand';
import ConsentGate from './ConsentGate';
import { initializeFacebookSdk, loadGoogleIdentityServices } from './oauth-clients';
import './auth-flow.css';

type PendingOAuth = {
  provider: OAuthProvider;
  token: string;
};

type OAuthSignInHandler = (
  provider: OAuthProvider,
  token: string,
  consent?: RegistrationConsent,
) => Promise<void>;

function messageFor(error: unknown, fallback: string) {
  if (error instanceof ApiError && error.code === 'EMAIL_ALREADY_REGISTERED') {
    return 'Email này đã có tài khoản. Hãy đăng nhập bằng email và mật khẩu; hệ thống không tự liên kết tài khoản.';
  }
  return error instanceof ApiError ? error.message : fallback;
}

export default function LoginPage({
  onAuthenticated,
  initialMessage,
}: {
  onAuthenticated: (session: AccountSession) => void;
  initialMessage?: string;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(initialMessage ?? '');
  const [oauthConfig, setOAuthConfig] = useState<OAuthClientConfiguration | null>(null);
  const [oauthConfigState, setOAuthConfigState] = useState<'loading' | 'ready' | 'error'>(
    'loading',
  );
  const [oauthConfigError, setOAuthConfigError] = useState('');
  const [oauthProviderError, setOAuthProviderError] = useState('');
  const [oauthBusy, setOAuthBusy] = useState(false);
  const [googleSdkLoaded, setGoogleSdkLoaded] = useState(false);
  const [googleButtonReady, setGoogleButtonReady] = useState(false);
  const [facebookSdkReady, setFacebookSdkReady] = useState(false);
  const [pendingOAuth, setPendingOAuth] = useState<PendingOAuth | null>(null);
  const googleButtonRef = useRef<HTMLDivElement>(null);
  const googleSdkRef = useRef<Awaited<ReturnType<typeof loadGoogleIdentityServices>> | null>(null);
  const facebookSdkRef = useRef<Awaited<ReturnType<typeof initializeFacebookSdk>> | null>(null);
  const oauthSignInRef = useRef<OAuthSignInHandler>(async () => {});

  useEffect(() => {
    const controller = new AbortController();
    getOAuthClientConfiguration(controller.signal)
      .then(({ data }) => {
        setOAuthConfig(data);
        setOAuthConfigState('ready');
      })
      .catch((requestError: unknown) => {
        if (controller.signal.aborted) return;
        setOAuthConfigError(
          requestError instanceof ApiError
            ? requestError.message
            : 'Không thể tải cấu hình đăng nhập bên ngoài.',
        );
        setOAuthConfigState('error');
      });
    return () => controller.abort();
  }, []);

  const googleClientId = oauthConfig?.googleClientId ?? '';
  const facebookAppId = oauthConfig?.facebookAppId ?? '';

  useEffect(() => {
    if (!googleClientId) return;
    let active = true;
    loadGoogleIdentityServices()
      .then((sdk) => {
        if (!active) return;
        googleSdkRef.current = sdk;
        setGoogleSdkLoaded(true);
      })
      .catch((sdkError: unknown) => {
        if (active) {
          setOAuthProviderError(
            sdkError instanceof Error
              ? 'Không thể tải đăng nhập Google. Vui lòng thử lại sau.'
              : 'Không thể tải đăng nhập Google.',
          );
        }
      });
    return () => {
      active = false;
      googleSdkRef.current = null;
    };
  }, [googleClientId]);

  useEffect(() => {
    if (!facebookAppId) return;
    let active = true;
    initializeFacebookSdk(facebookAppId)
      .then((sdk) => {
        if (!active) return;
        facebookSdkRef.current = sdk;
        setFacebookSdkReady(true);
      })
      .catch(() => {
        if (active) {
          setOAuthProviderError('Không thể tải đăng nhập Facebook. Vui lòng thử lại sau.');
        }
      });
    return () => {
      active = false;
      facebookSdkRef.current = null;
    };
  }, [facebookAppId]);

  useEffect(() => {
    const sdk = googleSdkRef.current;
    const parent = googleButtonRef.current;
    if (!googleSdkLoaded || !googleClientId || !sdk || !parent) {
      setGoogleButtonReady(false);
      return;
    }

    let active = true;
    sdk.accounts.id.initialize({
      client_id: googleClientId,
      callback: (response) => {
        if (!response.credential) {
          setOAuthProviderError('Google không trả về thông tin đăng nhập hợp lệ.');
          return;
        }
        void oauthSignInRef.current('GOOGLE', response.credential);
      },
    });

    const renderButton = () => {
      const container = googleButtonRef.current;
      if (!active || !container) return;
      container.replaceChildren();
      sdk.accounts.id.renderButton(container, {
        theme: 'outline',
        size: 'large',
        text: 'continue_with',
        shape: 'rectangular',
        width: Math.min(400, Math.max(200, Math.floor(container.clientWidth))),
        logo_alignment: 'left',
        locale: 'vi',
      });
      setGoogleButtonReady(true);
    };

    renderButton();
    window.addEventListener('resize', renderButton);
    return () => {
      active = false;
      window.removeEventListener('resize', renderButton);
    };
  }, [googleClientId, googleSdkLoaded]);

  async function signInWithOAuth(
    provider: OAuthProvider,
    token: string,
    consent?: RegistrationConsent,
  ) {
    setOAuthProviderError('');
    setOAuthBusy(true);
    try {
      await oauthSignIn({ provider, token, ...(consent ? { consent } : {}) });
      const { data } = await getAccountSession();
      setPendingOAuth(null);
      onAuthenticated(data);
    } catch (requestError) {
      if (
        requestError instanceof ApiError &&
        requestError.code === 'CONSENT_REQUIRED' &&
        !consent
      ) {
        setPendingOAuth({ provider, token });
        return;
      }

      setOAuthProviderError(
        messageFor(requestError, 'Không thể đăng nhập bằng tài khoản này. Vui lòng thử lại.'),
      );
      if (consent) throw requestError;
    } finally {
      setOAuthBusy(false);
    }
  }

  oauthSignInRef.current = signInWithOAuth;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login({ email: email.trim(), password });
      const { data } = await getAccountSession();
      onAuthenticated(data);
    } catch (requestError) {
      setError(messageFor(requestError, 'Không thể đăng nhập. Vui lòng thử lại.'));
    } finally {
      setSubmitting(false);
    }
  }

  function startFacebookSignIn() {
    const sdk = facebookSdkRef.current;
    if (!sdk || oauthBusy) return;
    setOAuthProviderError('');
    setOAuthBusy(true);
    try {
      sdk.login(
        (response) => {
          const token = response.authResponse?.accessToken;
          if (!token) {
            setOAuthProviderError('Bạn chưa cấp quyền đăng nhập bằng Facebook.');
            setOAuthBusy(false);
            return;
          }
          void oauthSignInRef.current('FACEBOOK', token);
        },
        { scope: 'email' },
      );
    } catch {
      setOAuthProviderError('Không thể mở cửa sổ đăng nhập Facebook. Vui lòng thử lại.');
      setOAuthBusy(false);
    }
  }

  const facebookReady = Boolean(facebookAppId && facebookSdkReady);

  return (
    <div className="auth-page auth-page-login">
      <main className="auth-main">
        <section className="auth-card auth-login-card" aria-labelledby="login-title">
          <AuthBrand />
          <h1 className="auth-title" id="login-title">
            Đăng nhập
          </h1>
          <p className="auth-subtitle">Chào mừng bạn trở lại với Sức khỏe AI</p>

          <div
            className="auth-provider-buttons"
            aria-label="Đăng nhập bằng nhà cung cấp"
            aria-busy={oauthBusy}
          >
            <div className="auth-provider-button-shell">
              {googleSdkLoaded && googleClientId ? (
                <div
                  ref={googleButtonRef}
                  className={`auth-google-button${!googleButtonReady || oauthBusy || submitting ? ' is-disabled' : ''}`}
                  aria-label="Tiếp tục với Google"
                  aria-disabled={!googleButtonReady || oauthBusy || submitting}
                />
              ) : (
                <button type="button" disabled>
                  <img src={googleIcon} alt="" />
                  {oauthConfigState === 'loading'
                    ? 'Đang tải Google…'
                    : googleClientId
                      ? 'Đang kết nối với Google…'
                      : 'Google chưa được cấu hình'}
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={startFacebookSignIn}
              disabled={!facebookReady || oauthBusy || submitting}
            >
              <span className="auth-facebook-mark">
                <img src={facebookIcon} alt="" />
              </span>
              {oauthConfigState === 'loading'
                ? 'Đang tải Facebook…'
                : facebookAppId
                  ? 'Tiếp tục với Facebook'
                  : 'Facebook chưa được cấu hình'}
            </button>
          </div>
          {oauthConfigState === 'error' && (
            <p className="auth-provider-status" role="alert">
              {oauthConfigError}
            </p>
          )}
          {oauthProviderError && (
            <p className="auth-error auth-provider-status" role="alert">
              {oauthProviderError}
            </p>
          )}
          <div className="auth-divider">
            <span />
            <p>hoặc đăng nhập bằng email</p>
            <span />
          </div>

          <form className="auth-form auth-login-form" onSubmit={submit}>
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
            <button className="auth-submit auth-login-submit" type="submit" disabled={submitting}>
              {submitting ? 'Đang đăng nhập…' : 'Đăng nhập'}
            </button>
          </form>

          <p className="auth-account-link">
            Chưa có tài khoản? <a href="#register">Đăng ký ngay</a>
          </p>
        </section>
      </main>
      {pendingOAuth && (
        <ConsentGate
          mode="oauth-signup"
          onClose={() => {
            setPendingOAuth(null);
            setOAuthProviderError('');
          }}
          onConsentReady={(consent) =>
            signInWithOAuth(pendingOAuth.provider, pendingOAuth.token, consent)
          }
        />
      )}
    </div>
  );
}
