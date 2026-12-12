import { useEffect, useState } from 'react';
import { getJson } from '../../lib/api';

const brandIcon = new URL('../knowledge/assets/brand-plus-signed-in.svg', import.meta.url).href;
const accountIcon = new URL('../knowledge/assets/account.svg', import.meta.url).href;

export function ChatHeader() {
  const [viewerName, setViewerName] = useState<string>('Người dùng mẫu');
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void getJson<{ displayName?: string }>('/api/v1/accounts/me', controller.signal)
      .then(({ data }) => {
        if (!controller.signal.aborted && data?.displayName?.trim()) {
          setViewerName(data.displayName.trim());
        }
      })
      .catch(() => {
        // Keep the baseline placeholder label when previewing without an active account session.
      });
    return () => controller.abort();
  }, []);

  return (
    <header className="chat-header">
      <div className="chat-header-inner">
        <a className="chat-brand" href="#overview" aria-label="Sức khỏe AI · Trang chủ">
          <span className="chat-brand-mark">
            <img src={brandIcon} alt="" width={22} height={22} />
          </span>
          <span>Sức khỏe AI</span>
        </a>

        <nav className="chat-header-nav" aria-label="Điều hướng chính">
          <a href="#overview">Trang chủ</a>
          <a href="#knowledge">Kiến thức</a>
          <a href="#knowledge?tab=facilities">Cơ sở y tế</a>
          <a href="#health">Sức khỏe</a>
          <a href="#lifestyle">Lối sống</a>
        </nav>

        <div className="chat-header-actions">
          <a href="#accounts" className="chat-viewer-pill" aria-label={`Tài khoản: ${viewerName}`}>
            <span className="chat-avatar">
              <img src={accountIcon} alt="" width={16} height={16} />
            </span>
            <span className="chat-viewer-name">{viewerName}</span>
          </a>

          <button
            type="button"
            className="chat-menu-toggle"
            aria-expanded={menuOpen}
            aria-controls="chat-mobile-nav"
            aria-label="Mở menu điều hướng"
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            <span aria-hidden="true">☰</span>
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav id="chat-mobile-nav" className="chat-mobile-nav" aria-label="Điều hướng di động">
          <a href="#overview" onClick={() => setMenuOpen(false)}>
            Trang chủ
          </a>
          <a href="#knowledge" onClick={() => setMenuOpen(false)}>
            Kiến thức
          </a>
          <a href="#knowledge?tab=facilities" onClick={() => setMenuOpen(false)}>
            Cơ sở y tế
          </a>
          <a href="#health" onClick={() => setMenuOpen(false)}>
            Sức khỏe
          </a>
          <a href="#lifestyle" onClick={() => setMenuOpen(false)}>
            Lối sống
          </a>
        </nav>
      )}
    </header>
  );
}
