import { useEffect, useState, type ReactNode } from 'react';
import { modules } from '@health/contracts';
import { ApiError, getAccountSession, logout, type AccountSession } from './lib/api';
import { AccountSessionContext } from './lib/session-context';
import { modulePages } from './modules';
import RegistrationPage from './modules/accounts/RegistrationPage';
import ConsentGate from './modules/accounts/ConsentGate';
import LoginPage from './modules/accounts/LoginPage';
import PasswordRecoveryPage from './modules/accounts/PasswordRecoveryPage';
import BackOfficeShellPage from './modules/backoffice/BackOfficeShellPage';
import { CustomerLayout } from './modules/customer/CustomerLayout';
import CustomerShellPage from './modules/customer/CustomerShellPage';
import type { CustomerSection } from './components/CustomerHeader';
import {
  afterLogin,
  canAccessCustomerView,
  canUsePersonalWorkspace,
  checksSession,
  isCustomerView,
  requiredBackOfficeRole,
  requiresCustomerSession,
  requiresSession,
  resolveView,
  roleLandingView,
  type View,
} from './routes';

function currentView(): View {
  return resolveView(window.location.hash);
}

function customerAuthPrompt(view: View): string {
  switch (view) {
    case 'chat':
      return 'Tính năng Trò chuyện với trợ lý AI yêu cầu đăng nhập để tiếp tục.';
    case 'health':
      return 'Hồ sơ và chỉ số sức khỏe yêu cầu đăng nhập để tiếp tục.';
    case 'lifestyle':
      return 'Lộ trình lối sống và nhắc nhở yêu cầu đăng nhập để tiếp tục.';
    case 'accounts':
      return 'Quản lý tài khoản cá nhân yêu cầu đăng nhập để tiếp tục.';
    default:
      return 'Vui lòng đăng nhập để tiếp tục.';
  }
}

export function App() {
  const [view, setView] = useState<View>(currentView);
  const [session, setSession] = useState<AccountSession | null>(null);
  const [initialSessionReady, setInitialSessionReady] = useState(false);
  const [sessionState, setSessionState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [sessionCheckedFor, setSessionCheckedFor] = useState<View | null>(null);
  const [sessionError, setSessionError] = useState('');
  const [authMessage, setAuthMessage] = useState('');
  const [actionError, setActionError] = useState('');
  const [sessionRetry, setSessionRetry] = useState(0);
  useEffect(() => {
    const onHashChange = () => {
      setView(currentView());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);
  useEffect(() => {
    const onLogout = () => {
      setSession(null);
      setInitialSessionReady(true);
      setAuthMessage('Bạn đã đăng xuất.');
      setActionError('');
    };
    const onSessionExpired = () => {
      setSession(null);
      setInitialSessionReady(true);
      // The account menu also probes the session on public pages.
      if (!requiresSession(currentView())) return;
      setAuthMessage('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
      setActionError('');
      window.location.hash = '#login';
    };
    const onSessionRefresh = () => {
      setSessionRetry((value) => value + 1);
    };
    window.addEventListener('health-account-logout', onLogout);
    window.addEventListener('health-account-session-expired', onSessionExpired);
    window.addEventListener('health-account-session-refresh', onSessionRefresh);
    return () => {
      window.removeEventListener('health-account-logout', onLogout);
      window.removeEventListener('health-account-session-expired', onSessionExpired);
      window.removeEventListener('health-account-session-refresh', onSessionRefresh);
    };
  }, []);
  useEffect(() => {
    if (!checksSession(view) || view === 'home') {
      setSessionState('idle');
      setSessionCheckedFor(null);
      setSessionError('');
      if (view === 'login' || view === 'forgot-password') {
        setInitialSessionReady(true);
        return;
      }
      const controller = new AbortController();
      void getAccountSession(controller.signal)
        .then(({ data }) => {
          if (!controller.signal.aborted) {
            setSession(data);
            setInitialSessionReady(true);
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setSession(null);
            setInitialSessionReady(true);
          }
        });
      return () => controller.abort();
    }

    const controller = new AbortController();
    setSessionState('loading');
    setSessionCheckedFor(null);
    setSessionError('');
    getAccountSession(controller.signal)
      .then(({ data }) => {
        if (!controller.signal.aborted) {
          setSession(data);
          setInitialSessionReady(true);
          setSessionCheckedFor(view);
          setSessionState('ready');
        }
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && error.status === 401) {
          setSession(null);
          setInitialSessionReady(true);
          setSessionCheckedFor(view);
          setSessionState('ready');
          if (requiredBackOfficeRole(view)) {
            setAuthMessage('Vui lòng đăng nhập để mở không gian làm việc của bạn.');
            window.location.hash = '#login';
          }
          return;
        }
        setInitialSessionReady(true);
        setSessionError(
          error instanceof ApiError
            ? error.message
            : 'Không thể xác minh phiên đăng nhập. Vui lòng thử lại.',
        );
        setSessionCheckedFor(view);
        setSessionState('error');
      });
    return () => controller.abort();
  }, [view, sessionRetry]);
  useEffect(() => {
    if (!session) return;
    if (
      checksSession(view) &&
      view !== 'home' &&
      (sessionState !== 'ready' || sessionCheckedFor !== view)
    )
      return;
    const requiredRole = requiredBackOfficeRole(view);
    const landing = roleLandingView(session.roles);
    if (
      view === 'register' ||
      (view === 'login' && landing !== 'home') ||
      (requiredRole && !session.roles.includes(requiredRole)) ||
      !canUsePersonalWorkspace(view, session.roles)
    ) {
      window.location.replace(
        '#' + (canUsePersonalWorkspace(landing, session.roles) ? landing : 'accounts'),
      );
    }
  }, [session, sessionCheckedFor, sessionState, view]);
  useEffect(() => {
    const title =
      view === 'home'
        ? 'Trang chủ'
        : view === 'facilities'
          ? 'Cơ sở y tế'
          : view === 'register'
            ? 'Tạo tài khoản'
            : view === 'login'
              ? 'Đăng nhập'
              : view === 'forgot-password'
                ? 'Khôi phục mật khẩu'
                : view === 'accounts'
                  ? 'Tài khoản'
                  : requiredBackOfficeRole(view)
                    ? view.startsWith('admin')
                      ? 'Không gian quản trị'
                      : 'Không gian chuyên gia'
                    : modules.find((item) => item.id === view)?.title;
    const pageTitles = {
      'expert-content': 'Bài viết và mẫu kế hoạch',
      'expert-review': 'Quản trị nội dung',
    };
    const pageTitle =
      view === 'expert-content' || view === 'expert-review' ? pageTitles[view] : title;
    document.title = `${pageTitle ?? 'Trang chủ'} · Trợ lý Sức khỏe AI`;
  }, [view]);
  function handleAuthenticated(nextSession: AccountSession) {
    setSession(nextSession);
    setInitialSessionReady(true);
    setAuthMessage('');
    window.dispatchEvent(
      new CustomEvent('health-account-session-updated', { detail: nextSession }),
    );
    if (requiresCustomerSession(view) && roleLandingView(nextSession.roles) === 'home') {
      setSessionState('ready');
      setSessionError('');
      setSessionCheckedFor(view);
      return;
    }
    window.location.hash = `#${afterLogin(nextSession.roles, window.location.hash)}`;
  }

  const moduleId = modules.find((item) => item.id === view)?.id;
  const Page =
    view === 'facilities' ? modulePages.knowledge : moduleId ? modulePages[moduleId] : null;
  const customerSection: CustomerSection =
    view === 'health' || view === 'chat' || view === 'lifestyle'
      ? view
      : view === 'accounts'
        ? 'account'
        : view === 'facilities'
          ? 'facilities'
          : view === 'knowledge'
            ? 'articles'
            : view === 'login' || view === 'register' || view === 'forgot-password'
              ? 'auth'
              : 'home';
  const staffRole = requiredBackOfficeRole(view);

  if (checksSession(view) && view !== 'home') {
    if (sessionCheckedFor !== view || sessionState === 'loading') {
      return <SessionMessage message="Đang kiểm tra phiên đăng nhập…" />;
    }
    if (sessionState === 'error' && (view === 'register' || staffRole || session)) {
      return (
        <SessionMessage
          message={sessionError}
          action={
            <button type="button" onClick={() => setSessionRetry((value) => value + 1)}>
              Thử lại
            </button>
          }
        />
      );
    }
  }
  if (session && (view === 'register' || !canUsePersonalWorkspace(view, session.roles)))
    return <SessionMessage message="Đang mở không gian làm việc…" />;
  if (staffRole && session) {
    if (!session.roles.includes(staffRole)) {
      return <SessionMessage message="Đang chuyển đến không gian phù hợp với vai trò của bạn…" />;
    }
    return (
      <BackOfficeShellPage
        role={staffRole}
        view={view}
        session={session}
        onLogout={() => {
          setActionError('');
          void logout()
            .then(() => {
              setSession(null);
              setAuthMessage('Bạn đã đăng xuất.');
              window.dispatchEvent(new Event('health-account-logout'));
              window.location.hash = '#login';
            })
            .catch((error: unknown) => {
              setActionError(
                error instanceof ApiError
                  ? error.message
                  : 'Không thể đăng xuất. Vui lòng thử lại.',
              );
            });
        }}
        actionError={actionError}
      />
    );
  }
  if (staffRole) {
    return <SessionMessage message={authMessage || 'Vui lòng đăng nhập để tiếp tục.'} />;
  }
  if (
    requiresCustomerSession(view) &&
    view !== 'accounts' &&
    session &&
    !session.currentTermsAccepted
  ) {
    return (
      <ConsentGate
        mode="session"
        onClose={() => {
          const staffHome = session.roles.some(
            (role) => role === 'ADMIN' || role === 'CONTENT_EXPERT',
          )
            ? roleLandingView(session.roles)
            : 'home';
          window.location.hash = `#${staffHome}`;
        }}
        onAccepted={(termsVersion) => {
          setSession((current) =>
            current
              ? { ...current, currentTermsVersion: termsVersion, currentTermsAccepted: true }
              : current,
          );
        }}
      />
    );
  }

  const sessionNotice =
    isCustomerView(view) && sessionError ? (
      <p className="customer-session-notice" role="alert">
        Không thể kiểm tra trạng thái phiên: {sessionError}
      </p>
    ) : null;

  let customerBody: ReactNode;
  if (view === 'register') {
    customerBody = <RegistrationPage onAuthenticated={handleAuthenticated} />;
  } else if (view === 'login') {
    const next = afterLogin(['USER'], window.location.hash);
    customerBody = (
      <LoginPage
        initialMessage={authMessage}
        promptMessage={next === 'home' ? '' : customerAuthPrompt(next)}
        onAuthenticated={handleAuthenticated}
      />
    );
  } else if (view === 'forgot-password') {
    customerBody = <PasswordRecoveryPage />;
  } else if (requiresCustomerSession(view) && !canAccessCustomerView(view, Boolean(session))) {
    customerBody = (
      <LoginPage
        key={view}
        promptMessage={customerAuthPrompt(view)}
        initialMessage={authMessage}
        onAuthenticated={handleAuthenticated}
      />
    );
  } else if ((view === 'knowledge' || view === 'facilities' || view === 'chat') && Page) {
    customerBody = <Page />;
  } else if (
    (view === 'health' || view === 'lifestyle' || view === 'accounts' || view === 'safety') &&
    Page
  ) {
    customerBody = (
      <main id="main-content" className="customer-layout-main" tabIndex={-1}>
        <Page />
      </main>
    );
  } else {
    customerBody = (
      <CustomerShellPage
        displayName={session?.displayName ?? ''}
        isAuthenticated={Boolean(session)}
      />
    );
  }

  return (
    <AccountSessionContext.Provider
      value={{ provided: true, session, loading: !initialSessionReady }}
    >
      {sessionNotice}
      <CustomerLayout active={customerSection}>{customerBody}</CustomerLayout>
    </AccountSessionContext.Provider>
  );
}

function SessionMessage({ message, action }: { message: string; action?: ReactNode }) {
  return (
    <main className="session-message-page">
      <section role={action ? 'alert' : 'status'}>
        <h1>Phiên làm việc</h1>
        <p>{message}</p>
        {action}
        <a href="#login">Đăng nhập</a>
        <a href="#home">Trang khách hàng</a>
      </section>
    </main>
  );
}
