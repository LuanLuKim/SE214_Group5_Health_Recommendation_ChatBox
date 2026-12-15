import { useEffect, useState } from 'react';
import { ApiError, getAccountSession, logout, type AccountSession } from '../lib/api';

export function useCustomerAccount() {
  const [session, setSession] = useState<AccountSession | null>(null);
  const [error, setError] = useState('');
  const [logoutPending, setLogoutPending] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void getAccountSession(controller.signal)
      .then(({ data }) => {
        if (!controller.signal.aborted) setSession(data);
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        if (!(cause instanceof ApiError && cause.status === 401)) {
          setError(
            cause instanceof ApiError ? cause.message : 'Không thể tải thông tin tài khoản.',
          );
        }
      });
    return () => controller.abort();
  }, []);

  async function handleLogout() {
    setLogoutPending(true);
    setError('');
    try {
      await logout();
      setSession(null);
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

  return { session, error, logoutPending, handleLogout };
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
