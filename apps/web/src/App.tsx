import { useEffect, useState, type ReactNode } from 'react';
import { modules } from '@health/contracts';
import { ApiError, getAccountSession, getModules, logout, type AccountSession } from './lib/api';
import { modulePages } from './modules';
import RegistrationPage from './modules/accounts/RegistrationPage';
import ConsentGate from './modules/accounts/ConsentGate';
import LoginPage from './modules/accounts/LoginPage';
import PasswordRecoveryPage from './modules/accounts/PasswordRecoveryPage';
import BackOfficeShellPage from './modules/backoffice/BackOfficeShellPage';
import { CustomerLayout } from './modules/customer/CustomerLayout';
import CustomerShellPage from './modules/customer/CustomerShellPage';
import AuthoringPage from './modules/knowledge/AuthoringPage';
import type { CustomerSection } from './components/CustomerHeader';
import {
  canAccessCustomerView,
  canUsePersonalWorkspace,
  isCustomerView,
  requiredBackOfficeRole,
  requiresCustomerSession,
  requiresSession,
  checksSession,
  resolveView,
  roleLandingView,
  type View,
} from './routes';

function currentView(): View {
  return resolveView(window.location.hash);
}

export function App() {
  const [view, setView] = useState<View>(currentView);
  const [connection, setConnection] = useState<'loading' | 'connected' | 'offline'>('loading');
  const [refresh, setRefresh] = useState(0);
  const [session, setSession] = useState<AccountSession | null>(null);
  const [sessionState, setSessionState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [sessionCheckedFor, setSessionCheckedFor] = useState<View | null>(null);
  const [sessionError, setSessionError] = useState('');
  const [authMessage, setAuthMessage] = useState('');
  const [actionError, setActionError] = useState('');
  const [sessionRetry, setSessionRetry] = useState(0);
  useEffect(() => {
    const onHashChange = () => setView(currentView());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);
  useEffect(() => {
    const onLogout = () => {
      setSession(null);
      setAuthMessage('Bạn đã đăng xuất.');
      setActionError('');
    };
    const onSessionExpired = () => {
      setSession(null);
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
    if (!checksSession(view)) {
      setSessionState('idle');
      setSessionCheckedFor(null);
      setSessionError('');
      return;
    }

    const controller = new AbortController();
    setSessionState('loading');
    setSessionCheckedFor(null);
    setSessionError('');
    getAccountSession(controller.signal)
      .then(({ data }) => {
        if (!controller.signal.aborted) {
          setSession(data);
          setSessionCheckedFor(view);
          setSessionState('ready');
        }
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && error.status === 401) {
          setSession(null);
          if (isCustomerView(view)) {
            setAuthMessage('Vui lòng đăng nhập để mở trang khách hàng.');
          }
          setSessionCheckedFor(view);
          setSessionState('ready');
          if (requiredBackOfficeRole(view)) {
            setAuthMessage('Vui lòng đăng nhập để mở không gian làm việc của bạn.');
            window.location.hash = '#login';
          }
          return;
        }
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
    const requiredRole = requiredBackOfficeRole(view);
    if (
      sessionState === 'ready' &&
      sessionCheckedFor === view &&
      session &&
      (view === 'register' ||
        (requiredRole && !session.roles.includes(requiredRole)) ||
        !canUsePersonalWorkspace(view, session.roles))
    ) {
      const landing = roleLandingView(session.roles);
      window.location.hash = canUsePersonalWorkspace(landing, session.roles)
        ? `#${landing}`
        : '#accounts';
    }
  }, [session, sessionCheckedFor, sessionState, view]);
  useEffect(() => {
    if (
      isCustomerView(view) ||
      requiredBackOfficeRole(view) ||
      view === 'register' ||
      view === 'login' ||
      view === 'forgot-password'
    ) {
      return;
    }
    const controller = new AbortController();
    setConnection('loading');
    void getModules(controller.signal)
      .then((items) => {
        if (items.length !== modules.length) throw new Error('Unexpected module manifest');
        setConnection('connected');
      })
      .catch(() => {
        if (!controller.signal.aborted) setConnection('offline');
      });
    return () => controller.abort();
  }, [refresh, view]);
  useEffect(() => {
    const title =
      view === 'overview'
        ? 'Tổng quan'
        : view === 'home'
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
    const pageTitle = view === 'expert-content' || view === 'expert-review' ? pageTitles[view] : title;
    document.title = `${pageTitle} · Trợ lý Sức khỏe AI`;
  }, [view]);
  function handleAuthenticated(nextSession: AccountSession) {
    setSession(nextSession);
    setAuthMessage('');
    window.location.hash = `#${roleLandingView(nextSession.roles)}`;
  }
  if (checksSession(view)) {
    if (sessionCheckedFor !== view || sessionState === 'loading') {
      return <SessionMessage message="Đang kiểm tra phiên đăng nhập…" />;
    }
    if (sessionState === 'error') {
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
  if (view === 'register') {
    if (session) return <SessionMessage message="Đang chuyển về không gian làm việc…" />;
    return (
      <>
        <a
          className="skip-link"
          href="#registration-content"
          onClick={(event) => {
            event.preventDefault();
            document.getElementById('registration-content')?.focus();
          }}
        >
          Đến nội dung chính
        </a>
        <RegistrationPage onAuthenticated={handleAuthenticated} />
      </>
    );
  }
  if (view === 'login') {
    return <LoginPage initialMessage={authMessage} onAuthenticated={handleAuthenticated} />;
  }
  if (view === 'forgot-password') return <PasswordRecoveryPage />;
  const moduleId = modules.find((item) => item.id === view)?.id;
  const Page =
    view === 'facilities' ? modulePages.knowledge : moduleId ? modulePages[moduleId] : null;
  const customerSection: CustomerSection | null =
    view === 'health' || view === 'chat' || view === 'lifestyle'
      ? view
      : view === 'accounts'
        ? 'account'
        : null;
  const staffRole = requiredBackOfficeRole(view);
  if (requiresCustomerSession(view) && !canAccessCustomerView(view, Boolean(session))) {
    return <LoginPage initialMessage={authMessage} onAuthenticated={handleAuthenticated} />;
  }
  if (session && !canUsePersonalWorkspace(view, session.roles)) {
    return <SessionMessage message="Đang chuyển đến không gian phù hợp với vai trò của bạn…" />;
  }
  if (staffRole && session) {
    if (!session.roles.includes(staffRole)) {
      return <SessionMessage message="Đang chuyển đến không gian phù hợp với vai trò của bạn…" />;
    }
    if (view === 'expert-content') return <AuthoringPage />;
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
            : 'login';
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
  if (view === 'home') {
    return (
      <>
        {sessionNotice}
        <CustomerShellPage displayName={session?.displayName ?? ''} />
      </>
    );
  }
  if ((view === 'knowledge' || view === 'facilities' || view === 'chat') && Page) {
    return (
      <>
        <a
          className="skip-link"
          href="#main-content"
          onClick={(event) => {
            event.preventDefault();
            document.getElementById('main-content')?.focus();
          }}
        >
          Đến nội dung chính
        </a>
        {sessionNotice}
        <Page />
      </>
    );
  }
  if (customerSection && Page) {
    return (
      <>
        {sessionNotice}
        <CustomerLayout active={customerSection}>
          <main id="main-content" className="customer-layout-main" tabIndex={-1}>
            <Page />
          </main>
        </CustomerLayout>
      </>
    );
  }
  return (
    <div className="app-shell">
      <a
        className="skip-link"
        href="#main-content"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById('main-content')?.focus();
        }}
      >
        Đến nội dung chính
      </a>
      <aside className="sidebar">
        <a className="brand" href="#overview">
          <span className="brand-mark" aria-hidden="true">
            +
          </span>
          <span>
            Sức khỏe AI<small>SE214 · NHÓM 5</small>
          </span>
        </a>
        <div className="nav-label">KHÔNG GIAN LÀM VIỆC</div>
        <nav aria-label="Điều hướng chính">
          <a
            className={view === 'overview' ? 'active' : ''}
            aria-current={view === 'overview' ? 'page' : undefined}
            href="#overview"
          >
            <span className="nav-number">⌂</span>Tổng quan
          </a>
          {modules.map((module) => (
            <a
              key={module.id}
              className={view === module.id ? 'active' : ''}
              aria-current={view === module.id ? 'page' : undefined}
              href={`#${module.id}`}
            >
              <span className="nav-number">{String(module.number).padStart(2, '0')}</span>
              <span>{module.title}</span>
            </a>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <span className="small-dot" />
          Phiên bản nền tảng <strong>0.1.0</strong>
          <p>Sáu module · Một nền tảng chung</p>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <span>
            Trợ lý Sức khỏe AI{' '}
            <span className="breadcrumb">
              /{' '}
              {view === 'overview'
                ? 'Tổng quan'
                : `Module ${modules.find((item) => item.id === view)?.number}`}
            </span>
          </span>
          <span className={`connection ${connection}`} role="status">
            <span className="small-dot" />
            {connection === 'connected'
              ? 'API đã kết nối'
              : connection === 'loading'
                ? 'Đang kết nối API'
                : 'API chưa kết nối'}
          </span>
        </header>
        <main id="main-content" tabIndex={-1} key={view}>
          {Page ? (
            <Page />
          ) : (
            <>
              <div className="eyebrow">SE214 GROUP 5 · PROJECT BASELINE</div>
              <h1>
                Cùng xây dựng một
                <br />
                thói quen khỏe mạnh hơn.
              </h1>
              <p className="lead">
                Nền tảng phát triển cho trợ lý sức khỏe bằng tiếng Việt.
                <br className="desktop-break" /> Mỗi module có giao diện, API và phạm vi công việc
                riêng.
              </p>
              <div className="overview-line">
                <span>06 module</span>
                <span>19 use case</span>
                <span>React + TypeScript</span>
              </div>
              <section className="customer-entry" aria-labelledby="customer-entry-title">
                <div>
                  <div className="eyebrow">TRẢI NGHIỆM DÀNH CHO KHÁCH HÀNG</div>
                  <h2 id="customer-entry-title">Trang khách hàng</h2>
                  <p>
                    Tra cứu kiến thức và cơ sở y tế ngay. Đăng nhập để trò chuyện, theo dõi chỉ số
                    và quản lý lộ trình.
                  </p>
                </div>
                <nav className="entry-actions" aria-label="Truy cập ứng dụng">
                  <a href="#knowledge">Tra cứu</a>
                  <a href="#register">Đăng ký</a>
                  <a className="customer-entry-link" href="#home">Vào ứng dụng</a>
                </nav>
              </section>
              <div className="section-heading">
                <h2>Các module của dự án</h2>
                <span>Chọn module để bắt đầu</span>
              </div>
              <div className="module-grid">
                {modules.map((module) => (
                  <a className="module-card" key={module.id} href={`#${module.id}`}>
                    <div className="card-top">
                      <span className="module-number">
                        {String(module.number).padStart(2, '0')}
                      </span>
                      <span className="status">Mở module</span>
                    </div>
                    <h3>{module.title}</h3>
                    <p>{module.description}</p>
                    <div className="card-footer">
                      <span>{module.useCases.join(' · ')}</span>
                      <span className="card-arrow" aria-hidden="true">
                        ↗
                      </span>
                    </div>
                  </a>
                ))}
              </div>
              <div className="integration-strip">
                <div>
                  <h3>Kết nối frontend & backend</h3>
                  <p>
                    {connection === 'connected'
                      ? 'Sáu module đã được khai báo trong API dùng chung.'
                      : 'Khởi động cả hai ứng dụng bằng npm run dev để kiểm tra kết nối.'}
                  </p>
                </div>
                <button
                  className="secondary-button"
                  type="button"
                  disabled={connection === 'loading'}
                  onClick={() => setRefresh((value) => value + 1)}
                >
                  Kiểm tra lại <span aria-hidden="true">↻</span>
                </button>
              </div>
            </>
          )}
          <footer className="page-footer">
            <span>Thông tin chỉ để tham khảo, không thay thế chẩn đoán y khoa.</span>
            <span>SE214 / Nhóm 5</span>
          </footer>
        </main>
      </div>
    </div>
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
