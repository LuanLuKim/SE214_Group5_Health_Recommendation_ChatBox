import { useState } from 'react';
import { CustomerAccountMenu, useCustomerAccount } from './CustomerAccountMenu';

const brandIcon = new URL('../assets/customer/logo-plus.svg', import.meta.url).href;
const mobileBrandIcon = new URL('../assets/customer/logo-plus-mobile.svg', import.meta.url).href;
const menuIcon = new URL('../assets/customer/menu.svg', import.meta.url).href;

export type CustomerSection =
  | 'home'
  | 'articles'
  | 'facilities'
  | 'health'
  | 'chat'
  | 'lifestyle'
  | 'account'
  | 'auth';

const navigation: {
  label: string;
  href: string;
  section: CustomerSection;
  requiresAuth?: boolean;
}[] = [
  { label: 'Trang chủ', href: '#home', section: 'home' },
  { label: 'Kiến thức', href: '#knowledge', section: 'articles' },
  { label: 'Cơ sở y tế', href: '#knowledge?tab=facilities', section: 'facilities' },
  { label: 'Sức khỏe', href: '#health', section: 'health', requiresAuth: true },
  { label: 'Trò chuyện', href: '#chat', section: 'chat', requiresAuth: true },
  { label: 'Lối sống', href: '#lifestyle', section: 'lifestyle', requiresAuth: true },
];

export function CustomerHeader({ active }: { active: CustomerSection }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const account = useCustomerAccount();

  const closeMenu = () => setMenuOpen(false);

  return (
    <header className={`knowledge-header${account.session ? ' knowledge-header-signed-in' : ''}`}>
      <a className="knowledge-brand" href="#home" aria-label="Sức khỏe AI · Trang chủ">
        <span className="knowledge-brand-mark">
          <picture>
            <source media="(max-width: 760px)" srcSet={mobileBrandIcon} />
            <img src={brandIcon} alt="" width={22} height={22} />
          </picture>
        </span>
        <span>Sức khỏe AI</span>
      </a>
      <button
        className="knowledge-menu-toggle"
        type="button"
        aria-label={menuOpen ? 'Đóng menu' : 'Mở menu'}
        aria-expanded={menuOpen}
        aria-controls="customer-navigation"
        onClick={() => setMenuOpen((open) => !open)}
      >
        <img src={menuIcon} alt="" width={18} height={18} />
      </button>
      <nav
        id="customer-navigation"
        className={`knowledge-header-nav${menuOpen ? ' is-open' : ''}`}
        aria-label="Điều hướng chính"
      >
        {navigation.map((item) => {
          const lockedForGuest = Boolean(
            item.requiresAuth && !account.loading && !account.session,
          );
          return (
            <a
              key={item.section}
              href={item.href}
              className={lockedForGuest ? 'is-locked' : undefined}
              title={lockedForGuest ? 'Yêu cầu đăng nhập để tiếp tục' : undefined}
              aria-current={active === item.section ? 'page' : undefined}
              onClick={closeMenu}
            >
              <span>{item.label}</span>
              {lockedForGuest && (
                <svg
                  className="customer-nav-lock"
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="4" y="11" width="16" height="10" rx="2" />
                  <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                </svg>
              )}
            </a>
          );
        })}
        {!account.loading && !account.session && (
          <div className="knowledge-mobile-auth">
            <a
              href="#login"
              className="knowledge-button knowledge-button-secondary"
              onClick={closeMenu}
            >
              Đăng nhập
            </a>
            <a href="#register" className="knowledge-button" onClick={closeMenu}>
              Đăng ký
            </a>
          </div>
        )}
      </nav>
      {account.session ? (
        <CustomerAccountMenu
          session={account.session}
          error={account.error}
          logoutPending={account.logoutPending}
          onLogout={() => void account.handleLogout()}
        />
      ) : account.loading ? (
        <div className="knowledge-account-placeholder" aria-hidden="true" />
      ) : (
        <div className="knowledge-account-links">
          <a href="#login" className="knowledge-button knowledge-button-secondary">
            Đăng nhập
          </a>
          <a href="#register" className="knowledge-button">
            Đăng ký
          </a>
        </div>
      )}
    </header>
  );
}
