import { useEffect, useRef, useState } from 'react';
import googleIcon from '../../assets/oauth-google.svg';
import facebookIcon from '../../assets/oauth-facebook.svg';
import {
  ApiError,
  getOAuthClientConfiguration,
  type AccountSession,
  type OAuthClientConfiguration,
  type OAuthProvider,
  type RegistrationConsent,
} from '../../lib/api';
import ConsentGate from './ConsentGate';
import { initializeFacebookSdk, loadGoogleIdentityServices } from './oauth-clients';
import { authenticateProvider, providerError } from './oauth-flow';

type PendingOAuth = {
  provider: OAuthProvider;
  token: string;
};

type OAuthSignInHandler = (
  provider: OAuthProvider,
  token: string,
  consent?: RegistrationConsent,
) => Promise<void>;

export function OAuthAccess({
  mode,
  disabled,
  onBusyChange,
  onAuthenticated,
}: {
  mode: 'login' | 'register';
  disabled: boolean;
  onBusyChange: (busy: boolean) => void;
  onAuthenticated: (session: AccountSession) => void;
}) {
  const login = mode === 'login';
  const activeRef = useRef(false);
  const inFlight = useRef(false);
  useEffect(() => {
    activeRef.current = true;
    return () => {
      activeRef.current = false;
    };
  }, []);
  const [oauthConfig, setOAuthConfig] = useState<OAuthClientConfiguration | null>(null);
  const [oauthConfigState, setOAuthConfigState] = useState<'loading' | 'ready' | 'error'>(
    'loading',
  );
  const [oauthConfigError, setOAuthConfigError] = useState('');
  const [oauthProviderError, setOAuthProviderError] = useState('');
  const [oauthBusy, setOAuthBusy] = useState(false);
  const [googleUnavailable, setGoogleUnavailable] = useState(false);
  const [googleSdkLoaded, setGoogleSdkLoaded] = useState(false);
  const [googleButtonReady, setGoogleButtonReady] = useState(false);
  const [facebookSdkReady, setFacebookSdkReady] = useState(false);
  const [pendingOAuth, setPendingOAuth] = useState<PendingOAuth | null>(null);
  useEffect(() => {
    onBusyChange(oauthBusy || !!pendingOAuth);
  }, [onBusyChange, oauthBusy, pendingOAuth]);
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
  const facebookAppId = login ? (oauthConfig?.facebookAppId ?? '') : '';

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
          setGoogleUnavailable(true);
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
    try {
      sdk.accounts.id.initialize({
        client_id: googleClientId,
        callback: (response) => {
          if (!active) return;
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
    } catch {
      active = false;
      setGoogleUnavailable(true);
      setOAuthProviderError('Không thể hiển thị nút Google. Bạn vẫn có thể dùng email.');
    }
  }, [googleClientId, googleSdkLoaded]);

  async function signInWithOAuth(
    provider: OAuthProvider,
    token: string,
    consent?: RegistrationConsent,
  ) {
    if (inFlight.current || disabled || !activeRef.current || (pendingOAuth && !consent)) return;
    inFlight.current = true;
    setOAuthProviderError('');
    setOAuthBusy(true);
    try {
      const result = await authenticateProvider({
        provider,
        token,
        ...(consent ? { consent } : {}),
      });
      if (!activeRef.current) return;
      if (result.kind === 'consent') {
        setPendingOAuth({ provider, token });
      } else {
        setPendingOAuth(null);
        onAuthenticated(result.session);
      }
    } catch (error) {
      if (!activeRef.current) return;
      setPendingOAuth(null);
      setOAuthProviderError(providerError(error));
    } finally {
      inFlight.current = false;
      if (activeRef.current) {
        setOAuthBusy(false);
      }
    }
  }

  oauthSignInRef.current = signInWithOAuth;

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
    <>
      <div
        className="auth-provider-buttons"
        aria-label={login ? 'Đăng nhập bằng nhà cung cấp' : 'Đăng ký với Google'}
        inert={disabled || oauthBusy || !!pendingOAuth}
        aria-busy={oauthBusy}
      >
        <div className="auth-provider-button-shell">
          {googleSdkLoaded && googleClientId && !googleUnavailable ? (
            <div
              ref={googleButtonRef}
              className={`auth-google-button${!googleButtonReady || oauthBusy || disabled ? ' is-disabled' : ''}`}
              aria-label="Tiếp tục với Google"
              aria-disabled={!googleButtonReady || oauthBusy || disabled}
            />
          ) : (
            <button type="button" disabled>
              <img src={googleIcon} alt="" />
              {oauthConfigState === 'loading'
                ? 'Đang tải Google…'
                : googleUnavailable
                  ? 'Google tạm thời không khả dụng'
                  : googleClientId
                    ? 'Đang kết nối với Google…'
                    : 'Google chưa được cấu hình'}
            </button>
          )}
        </div>
        {login && (
          <button
            type="button"
            onClick={startFacebookSignIn}
            disabled={!facebookReady || oauthBusy || disabled}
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
        )}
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
    </>
  );
}
