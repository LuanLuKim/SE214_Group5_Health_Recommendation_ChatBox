import { useState } from 'react';
import { roleLandingView } from '../routes';
import { CustomerAccountMenu, useCustomerAccount } from './CustomerAccountMenu';

const brandIcon = new URL('../assets/customer/logo-plus.svg', import.meta.url).href;
const mobileBrandIcon = new URL('../assets/customer/logo-plus-mobile.svg', import.meta.url).href;
const menuIcon = new URL('../assets/customer/menu.svg', import.meta.url).href;

export type CustomerSection =
  'home' | 'articles' | 'facilities' | 'health' | 'chat' | 'lifestyle' | 'account';

const navigation: { label: string; href: string; section: CustomerSection }[] = [
  { label: 'Trang chủ', href: '#home', section: 'home' },
  { label: 'Kiến thức', href: '#knowledge', section: 'articles' },
  { label: 'Cơ sở y tế', href: '#knowledge?tab=facilities', section: 'facilities' },
];

export function CustomerHeader({ active }: { active: CustomerSection }) {
  const account = useCustomerAccount();
  return <CustomerNavigation active={active} account={account} />;
}

export function CustomerNavigation({
  active,
  account,
}: {
  active: CustomerSection;
  account: ReturnType<typeof useCustomerAccount>;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const homeHref = account.session ? `#${roleLandingView(account.session.roles)}` : '#welcome';
  const closeMenu = () => setMenuOpen(false);

  return (
    <header className={`knowledge-header${account.session ? ' knowledge-header-signed-in' : ''}`}>
      <a
        className="knowledge-brand"
        href={homeHref}
        aria-label="Sức khỏe AI · Trang chủ"
        onClick={closeMenu}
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
        {navigation.map((item) => (
          <a
            key={item.section}
            href={item.section === 'home' ? homeHref : item.href}
            aria-current={active === item.section ? 'page' : undefined}
            onClick={closeMenu}
          >
            {item.label}
          </a>
        ))}
        {account.session && (
          <>
            <a
              href="#health"
              aria-current={active === 'health' ? 'page' : undefined}
              onClick={closeMenu}
            >
              Sức khỏe
            </a>
            <a
              href="#chat"
              aria-current={active === 'chat' ? 'page' : undefined}
              onClick={closeMenu}
            >
              Trò chuyện
            </a>
            <a
              href="#lifestyle"
              aria-current={active === 'lifestyle' ? 'page' : undefined}
              onClick={closeMenu}
            >
              Lối sống
            </a>
          </>
        )}
        {!account.session && (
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
