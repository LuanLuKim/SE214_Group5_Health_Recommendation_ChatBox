import { canUsePersonalWorkspace } from '../routes';
import { useEffect, useRef, useState } from 'react';
import { CustomerAccountMenu, useCustomerAccount } from './CustomerAccountMenu';

const brandIcon = new URL('../assets/customer/logo-plus.svg', import.meta.url).href;
const mobileBrandIcon = new URL('../assets/customer/logo-plus-mobile.svg', import.meta.url).href;
const menuIcon = new URL('../assets/customer/menu.svg', import.meta.url).href;

export type CustomerSection =
  'home' | 'articles' | 'facilities' | 'health' | 'chat' | 'lifestyle' | 'account' | 'auth';

const paths = {
  home: 'M3 10 12 3l9 7v11h-6v-7H9v7H3Z',
  articles: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  facilities: 'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0ZM12 7v6m-3-3h6',
  chat: 'M21 11.5a9 9 0 0 1-9 9 10 10 0 0 1-4-.9L3 21l1.4-5A9 9 0 1 1 21 11.5ZM8 10h8m-8 4h5',
  health: 'M2 12h5l3-9 4 18 3-9h5',
  lifestyle: 'M20 3c-1 3-12-2-15 8-2 7 5 10 10 7 6-3 6-11 5-15ZM3 21l12-11',
};
const navigation: {
  label: string;
  href: string;
  section: keyof typeof paths;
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

  const personal = !account.session || canUsePersonalWorkspace('chat', account.session.roles);
  const closeMenu = () => setMenuOpen(false);

  const menuButton = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const dismiss = (event: Event) => {
      if (
        event.target instanceof Node &&
        !menu.current?.contains(event.target) &&
        !menuButton.current?.contains(event.target)
      )
        setMenuOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        menuButton.current?.focus();
      }
    };
    const wide = window.matchMedia('(min-width: 981px)');
    const close = () => setMenuOpen(false);
    wide.addEventListener('change', close);
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    document.addEventListener('keydown', escape);
    window.addEventListener('hashchange', close);
    return () => {
      wide.removeEventListener('change', close);
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
      document.removeEventListener('keydown', escape);
      window.removeEventListener('hashchange', close);
    };
  }, [menuOpen]);
  return (
    <header className={`knowledge-header${account.session ? ' knowledge-header-signed-in' : ''}`}>
      <a
        className="knowledge-brand"
        href="#home"
        onClick={closeMenu}
        aria-label="Sức khỏe AI · Trang chủ"
      >
        <span className="knowledge-brand-mark">
          <picture>
            <source media="(max-width: 760px)" srcSet={mobileBrandIcon} />
            <img src={brandIcon} alt="" width={22} height={22} />
          </picture>
        </span>
        <span>Sức khỏe AI</span>
      </a>
      <button
        ref={menuButton}
        className="knowledge-menu-toggle"
        type="button"
        aria-label={menuOpen ? 'Đóng menu' : 'Mở menu'}
        aria-expanded={menuOpen}
        aria-controls="customer-navigation"
        onClick={() => setMenuOpen((open) => !open)}
      >
        {menuOpen ? (
          <span aria-hidden="true">×</span>
        ) : (
          <img src={menuIcon} alt="" width={18} height={18} />
        )}
      </button>
      <nav
        ref={menu}
        id="customer-navigation"
        className={`knowledge-header-nav${menuOpen ? ' is-open' : ''}`}
        aria-label="Điều hướng chính"
      >
        {navigation.map((item) => {
          if (item.requiresAuth && !personal) return null;
          const lockedForGuest = Boolean(item.requiresAuth && !account.loading && !account.session);
          return (
            <a
              key={item.section}
              href={item.href}
              className={lockedForGuest ? 'is-locked' : undefined}
              aria-label={lockedForGuest ? item.label + ', cần đăng nhập' : item.label}
              data-section={item.section}
              aria-current={active === item.section ? 'page' : undefined}
              onClick={closeMenu}
            >
              <svg className="customer-symbol" viewBox="0 0 24 24" aria-hidden="true">
                <path d={paths[item.section]} />
              </svg>
              <span>
                {item.label}
                {lockedForGuest && <small>Cần đăng nhập</small>}
              </span>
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
