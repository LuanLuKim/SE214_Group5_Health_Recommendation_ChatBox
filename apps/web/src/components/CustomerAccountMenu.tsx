import { useEffect, useState } from 'react';
import { ApiError, getAccountSession, logout, type AccountSession } from '../lib/api';
import { useProvidedAccountSession } from '../lib/session-context';

export function useCustomerAccount() {
  const providedSession = useProvidedAccountSession();
  const [localSession, setLocalSession] = useState<AccountSession | null>(null);
  const [error, setError] = useState('');
  const [logoutPending, setLogoutPending] = useState(false);

  useEffect(() => {
    if (providedSession.provided) return;

    let activeController = new AbortController();
    const loadSession = () => {
      activeController.abort();
      activeController = new AbortController();
      const signal = activeController.signal;
      void getAccountSession(signal)
        .then(({ data }) => {
          if (!signal.aborted) setLocalSession(data);
        })
        .catch((cause: unknown) => {
          if (signal.aborted) return;
          if (cause instanceof ApiError && cause.status === 401) {
            setLocalSession(null);
            return;
          }
          setError(
            cause instanceof ApiError ? cause.message : 'Không thể tải thông tin tài khoản.',
          );
        });
    };

    const onLogout = () => {
      setLocalSession(null);
      setError('');
    };
    const onSessionUpdated = (event: Event) => {
      const detail = (event as CustomEvent<AccountSession | null>).detail;
      if (detail) {
        setLocalSession(detail);
        setError('');
      }
    };

    loadSession();
    window.addEventListener('health-account-logout', onLogout);
    window.addEventListener('health-account-session-refresh', loadSession);
    window.addEventListener('health-account-session-updated', onSessionUpdated);
    return () => {
      activeController.abort();
      window.removeEventListener('health-account-logout', onLogout);
      window.removeEventListener('health-account-session-refresh', loadSession);
      window.removeEventListener('health-account-session-updated', onSessionUpdated);
    };
  }, [providedSession.provided]);

  const session = providedSession.provided ? providedSession.session : localSession;
  const loading = providedSession.provided ? providedSession.loading : false;

  async function handleLogout() {
    setLogoutPending(true);
    setError('');
    try {
      await logout();
      setLocalSession(null);
      window.dispatchEvent(new Event('health-account-logout'));
      window.location.hash = '#login';
    } catch (cause: unknown) {
      setError(
        cause instanceof ApiError ? cause.message : 'Không thể đăng xuất. Vui lòng thử lại.',
      );
    } finally {
      setLogoutPending(false);
    }
  }

  return { session, loading, error, logoutPending, handleLogout };
}

export function CustomerAccountMenu({
  session,
  error,
  logoutPending,
  onLogout,
}: {
  session: AccountSession;
  error: string;
  logoutPending: boolean;
  onLogout: () => void;
}) {
  const workspaces = [
    ...(session.roles.includes('ADMIN') ? [{ label: 'Không gian quản trị', href: '#admin' }] : []),
    ...(session.roles.includes('CONTENT_EXPERT')
      ? [{ label: 'Không gian chuyên gia', href: '#expert' }]
      : []),
  ];

  return (
    <details className="customer-account-menu">
      <summary className="knowledge-viewer">
        <span className="knowledge-avatar">
          <span aria-hidden="true">{session.displayName.trim().slice(0, 1) || 'T'}</span>
        </span>
        <span className="customer-account-chevron" aria-hidden="true">
          ⌄
        </span>
        <span>{session.displayName}</span>
      </summary>
      <div className="customer-account-panel">
        <p className="customer-account-label">TÀI KHOẢN</p>
        <a
          href="#accounts"
          onClick={(event) => event.currentTarget.closest('details')?.removeAttribute('open')}
        >
          Tài khoản cá nhân
        </a>
        {workspaces.map((workspace) => (
          <a
            key={workspace.href}
            href={workspace.href}
            onClick={(event) => event.currentTarget.closest('details')?.removeAttribute('open')}
          >
            {workspace.label}
          </a>
        ))}
        <div className="customer-account-divider" aria-hidden="true" />
        <button
          type="button"
          disabled={logoutPending}
          onClick={(event) => {
            event.currentTarget.closest('details')?.removeAttribute('open');
            onLogout();
          }}
        >
          {logoutPending ? 'Đang đăng xuất…' : 'Đăng xuất'}
        </button>
        {error && (
          <p role="alert" className="customer-account-error">
            {error}
          </p>
        )}
      </div>
    </details>
  );
}
