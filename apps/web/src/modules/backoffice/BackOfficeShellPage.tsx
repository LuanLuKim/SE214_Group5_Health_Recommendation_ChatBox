import { useEffect, useState, type MouseEvent } from 'react';
import type { AccountSession } from '../../lib/api';
import type { View } from '../../routes';
import { SystemStatistics } from '../health/SystemStatistics';
import { RulesWorkspace } from '../safety/RulesWorkspace';
import UserAdministration from './UserAdministration';
import { backOfficeNavigation, workspaceLinks } from './backoffice-navigation';
import { ReviewQueue } from '../knowledge/ReviewQueue';
import { getReviewQueue } from '../knowledge/review-api';
import './backoffice.css';

type BackOfficeRole = 'ADMIN' | 'CONTENT_EXPERT';
const reviewIcons = Object.fromEntries(
  ['plus', 'user', 'chev', 'chat', 'heart', 'shield', 'home'].map((name) => [
    name,
    new URL(`../knowledge/assets/review/${name}.svg`, import.meta.url).href,
  ]),
);

const titles: Partial<Record<View, string>> = {
  admin: 'Tổng quan',
  'admin-users': 'Quản lý người dùng',
  'admin-statistics': 'Thống kê hệ thống',
  'admin-audit': 'Nhật ký kiểm toán',
  expert: 'Tổng quan',
  'expert-content': 'Bài viết & mẫu kế hoạch',
  'expert-rules': 'Quy tắc cảnh báo',
  'expert-review': 'Quản trị nội dung',
};

const descriptions: Partial<Record<View, string>> = {
  'admin-users': 'Tìm tài khoản, xem trạng thái và quản lý quyền truy cập.',
  'admin-statistics': 'Xem số liệu sử dụng tổng hợp theo khoảng thời gian.',
  'admin-audit': 'Xem lịch sử thao tác quản trị.',
  'expert-content': 'Soạn bài, chỉnh sửa mẫu lộ trình và gửi duyệt.',
  'expert-rules': 'Kiểm tra nguồn và gửi quy tắc cảnh báo để duyệt.',
  'expert-review': 'Duyệt nội dung, kiểm định câu trả lời và xem phản hồi ẩn danh.',
};

function PendingReviewCount() {
  const [count, setCount] = useState<number>();
  useEffect(() => {
    const controller = new AbortController();
    getReviewQueue({ limit: 1 }, controller.signal)
      .then(({ meta }) => {
        if (!controller.signal.aborted) setCount(meta?.total);
      })
      .catch(() => {
        /* The queue link remains available if the count cannot be loaded. */
      });
    return () => controller.abort();
  }, []);
  return count === undefined ? null : (
    <span className="workspace-pending">{count} mục chờ duyệt</span>
  );
}

function displayName(initials: string) {
  return initials.trim().slice(0, 2).toLocaleUpperCase('vi-VN') || 'TK';
}

export default function BackOfficeShellPage({
  role,
  view,
  session,
  onLogout,
  actionError,
}: {
  role: BackOfficeRole;
  view: View;
  session: AccountSession;
  onLogout: () => void;
  actionError?: string;
}) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const navigation = backOfficeNavigation(session.roles);
  const roleLabel = role === 'ADMIN' ? 'QUẢN TRỊ VIÊN' : 'CHUYÊN GIA';
  const isUserAdminPage = view === 'admin-users' || view === 'admin-audit';
  const pageTitle = titles[view];
  const availableRoles = [
    ...(session.roles.includes('ADMIN')
      ? [{ role: 'ADMIN' as const, label: 'Quản trị viên', href: '#admin' }]
      : []),
    ...(session.roles.includes('CONTENT_EXPERT')
      ? [{ role: 'CONTENT_EXPERT' as const, label: 'Chuyên gia', href: '#expert' }]
      : []),
  ];

  function closeMenu(event: MouseEvent<HTMLAnchorElement>) {
    setMobileNavOpen(false);
    event.currentTarget.closest('details')?.removeAttribute('open');
  }

  return (
    <div className={`backoffice-page${view === 'expert-review' ? ' review-page' : ''}`}>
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
      <aside className={`backoffice-sidebar${mobileNavOpen ? ' is-open' : ''}`}>
        <a className="backoffice-brand" href={role === 'ADMIN' ? '#admin' : '#expert'}>
          <span className="backoffice-brand-mark" aria-hidden="true">
            {view === 'expert-review' ? <img src={reviewIcons.plus} alt="" /> : '+'}
          </span>
          <span>
            Sức khỏe AI<small>SE214 · NHÓM 5</small>
          </span>
        </a>
        <p className="backoffice-nav-label">KHÔNG GIAN LÀM VIỆC</p>
        <a className="backoffice-role-switch" href={role === 'ADMIN' ? '#admin' : '#expert'}>
          <span className="backoffice-role-icon" aria-hidden="true">
            {view === 'expert-review' ? (
              <img src={reviewIcons.user} alt="" />
            ) : role === 'ADMIN' ? (
              '♙'
            ) : (
              '✦'
            )}
          </span>
          <span>
            {role === 'ADMIN' ? 'Quản trị viên' : 'Chuyên gia'}
            <small>{role === 'ADMIN' ? 'Quản lý hệ thống' : 'Nội dung sức khỏe'}</small>
          </span>
          <span aria-hidden="true">
            {view === 'expert-review' ? <img src={reviewIcons.chev} alt="" /> : '⌄'}
          </span>
        </a>
        <nav className="backoffice-nav" aria-label="Điều hướng không gian làm việc">
          {navigation.overview && (
            <a
              className={view === navigation.overview.view ? 'is-active' : ''}
              aria-current={view === navigation.overview.view ? 'page' : undefined}
              href={navigation.overview.href}
              onClick={() => setMobileNavOpen(false)}
            >
              <span className="backoffice-nav-icon" aria-hidden="true">
                {navigation.overview.icon}
              </span>
              <span>{navigation.overview.label}</span>
            </a>
          )}
          {navigation.groups.map((group) => (
            <div className="backoffice-nav-group" key={group.role}>
              {navigation.groups.length > 1 && (
                <p className="backoffice-nav-group-label">{group.label}</p>
              )}
              {group.items.map((item) => (
                <a
                  key={item.view}
                  className={view === item.view ? 'is-active' : ''}
                  aria-current={view === item.view ? 'page' : undefined}
                  href={item.href}
                  onClick={() => setMobileNavOpen(false)}
                >
                  <span className="backoffice-nav-icon" aria-hidden="true">
                    {view === 'expert-review' && item.view !== 'expert-review' ? (
                      <img
                        src={
                          reviewIcons[
                            item.view === 'expert-content'
                              ? 'chat'
                              : item.view === 'expert-rules'
                                ? 'heart'
                                : 'home'
                          ]
                        }
                        alt=""
                      />
                    ) : (
                      item.icon
                    )}
                  </span>
                  <span>{item.label}</span>
                </a>
              ))}
            </div>
          ))}
        </nav>
        <div className="backoffice-sidebar-bottom">
          <div className="backoffice-disclaimer">
            <span aria-hidden="true">
              {view === 'expert-review' ? <img src={reviewIcons.shield} alt="" /> : '◇'}
            </span>
            <strong>Sức khỏe của bạn, ưu tiên của tôi</strong>
            <p>AI hỗ trợ tham khảo, không thay thế chẩn đoán y khoa.</p>
          </div>
          <a
            className="backoffice-customer-link"
            href="#knowledge"
            onClick={() => setMobileNavOpen(false)}
          >
            <span aria-hidden="true">
              {view === 'expert-review' ? <img src={reviewIcons.home} alt="" /> : '⌂'}
            </span>
            Tra cứu kiến thức
          </a>
        </div>
      </aside>

      <div className="backoffice-workspace">
        <header className="backoffice-topbar">
          <button
            className="backoffice-menu-toggle"
            type="button"
            aria-label={mobileNavOpen ? 'Đóng menu điều hướng' : 'Mở menu điều hướng'}
            aria-expanded={mobileNavOpen}
            onClick={() => setMobileNavOpen((open) => !open)}
          >
            <span aria-hidden="true">{mobileNavOpen ? '×' : '☰'}</span>
          </button>
          <p>
            {role === 'ADMIN' ? 'Quản trị' : 'Chuyên gia'}
            <span aria-hidden="true"> / </span>
            {pageTitle}
          </p>
          <details className="backoffice-user-menu">
            <summary>
              <span className="backoffice-avatar" aria-hidden="true">
                {displayName(session.displayName)}
              </span>
              <span>
                {session.displayName}
                <small>{roleLabel}</small>
              </span>
              <span className="backoffice-menu-chevron" aria-hidden="true">
                ⌄
              </span>
            </summary>
            <div className="backoffice-user-menu-panel">
              <p>TÀI KHOẢN</p>
              <a href="#accounts" onClick={closeMenu}>
                Tài khoản cá nhân
              </a>
              <div className="backoffice-user-menu-divider" aria-hidden="true" />
              <p>Chuyển không gian</p>
              {availableRoles.map((item) => (
                <a key={item.role} href={item.href} onClick={closeMenu}>
                  {item.label}
                </a>
              ))}
              <a href="#knowledge?tab=facilities" onClick={closeMenu}>
                Tra cứu cơ sở y tế
              </a>
              <button
                type="button"
                onClick={(event) => {
                  event.currentTarget.closest('details')?.removeAttribute('open');
                  onLogout();
                }}
              >
                Đăng xuất
              </button>
            </div>
          </details>
        </header>
        <main
          className={`backoffice-content${isUserAdminPage ? ' is-user-admin' : ''}`}
          id="main-content"
          tabIndex={-1}
        >
          <div className="backoffice-content-heading">
            <div>
              <p className="backoffice-eyebrow">{roleLabel}</p>
              <h1>{titles[view]}</h1>
              <p className="backoffice-description">
                {role === 'ADMIN'
                  ? 'Không gian quản trị hệ thống Sức khỏe AI.'
                  : view === 'expert-review'
                    ? 'Rà soát nội dung và xử lý phản hồi AI được chia sẻ ẩn danh.'
                    : 'Quản lý nội dung sức khỏe và quy tắc cảnh báo.'}
              </p>
            </div>
            <span className="backoffice-role-badge">
              {role === 'ADMIN' ? 'QUẢN TRỊ' : 'CHUYÊN GIA'}
            </span>
          </div>
          {actionError && (
            <p className="backoffice-error" role="alert">
              {actionError}
            </p>
          )}
          {isUserAdminPage ? (
            <UserAdministration
              key={view}
              currentUserId={session.id}
              initialTab={view === 'admin-audit' ? 'audit' : 'users'}
            />
          ) : view === 'expert-review' ? (
            <ReviewQueue />
          ) : view === 'admin-statistics' ? (
            <SystemStatistics />
          ) : view === 'expert-rules' ? (
            <RulesWorkspace />
          ) : (
            <nav className="workspace-links" aria-label="Chức năng trong không gian làm việc">
              {workspaceLinks(session.roles, role).map((item) => (
                <a key={item.view} href={item.href}>
                  <div>
                    <strong>{item.label}</strong>
                    <p>{descriptions[item.view]}</p>
                    {item.view === 'expert-review' && <PendingReviewCount />}
                  </div>
                  <span aria-hidden="true">›</span>
                </a>
              ))}
            </nav>
          )}
        </main>
      </div>
    </div>
  );
}
