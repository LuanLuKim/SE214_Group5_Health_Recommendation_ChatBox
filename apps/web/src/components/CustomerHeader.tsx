import { useEffect, useState } from 'react';
import { getJson } from '../lib/api';

const brandIcon = new URL('../assets/customer/logo-plus.svg', import.meta.url).href;
const mobileBrandIcon = new URL('../assets/customer/logo-plus-mobile.svg', import.meta.url).href;
const accountAvatar = new URL('../assets/customer/avatar.png', import.meta.url).href;
const menuIcon = new URL('../assets/customer/menu.svg', import.meta.url).href;

export type CustomerSection = 'home' | 'articles' | 'facilities' | 'health' | 'chat' | 'lifestyle';

const navigation: { label: string; href: string; section: CustomerSection }[] = [
  { label: 'Trang chủ', href: '#home', section: 'home' },
  { label: 'Kiến thức', href: '#knowledge', section: 'articles' },
  { label: 'Cơ sở y tế', href: '#knowledge?tab=facilities', section: 'facilities' },
];

export function CustomerHeader({ active }: { active: CustomerSection }) {
  const [viewer, setViewer] = useState<{ displayName: string } | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void getJson<{ displayName: string }>('/api/v1/accounts/me', controller.signal)
      .then(({ data }) => {
        if (!controller.signal.aborted && data) {
          setViewer({
            displayName:
              typeof data.displayName === 'string' && data.displayName.trim()
                ? data.displayName
                : 'Tài khoản',
          });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setViewer(null);
      });
    return () => controller.abort();
  }, []);

  const closeMenu = () => setMenuOpen(false);

  return (
    <header className={`knowledge-header${viewer ? ' knowledge-header-signed-in' : ''}`}>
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
        {navigation.map((item) => (
          <a
            key={item.section}
            href={item.href}
            aria-current={active === item.section ? 'page' : undefined}
            onClick={closeMenu}
          >
            {item.label}
          </a>
        ))}
        {viewer && (
          <>
            <a
              href="#health"
              aria-current={active === 'health' ? 'page' : undefined}
              onClick={closeMenu}
            >
              Sức khỏe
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
        {!viewer && (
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
      {viewer ? (
        <div className="knowledge-viewer">
          <span className="knowledge-avatar">
            <img
              src={accountAvatar}
              alt={`Ảnh đại diện của ${viewer.displayName}`}
              width={38}
              height={38}
            />
          </span>
          <span>{viewer.displayName}</span>
        </div>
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
