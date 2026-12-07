import { useEffect, useState } from 'react';
import { getJson } from '../../lib/api';

const brandIcon = new URL('./assets/brand-plus.svg', import.meta.url).href;
const signedInBrandIcon = new URL('./assets/brand-plus-signed-in.svg', import.meta.url).href;
const accountIcon = new URL('./assets/account.svg', import.meta.url).href;

export function KnowledgeHeader({ active }: { active: 'articles' | 'facilities' }) {
  const [viewer, setViewer] = useState<{ displayName: string } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    // Public knowledge remains available even when there is no account session.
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

  return (
    <header className={`knowledge-header${viewer ? ' knowledge-header-signed-in' : ''}`}>
      <a className="knowledge-brand" href="#overview" aria-label="Sức khỏe AI · Trang chủ">
        <span className="knowledge-brand-mark">
          <img
            src={viewer ? signedInBrandIcon : brandIcon}
            alt=""
            width={viewer ? 22 : 24}
            height={viewer ? 22 : 24}
          />
        </span>
        <span>Sức khỏe AI</span>
      </a>
      <nav className="knowledge-header-nav" aria-label="Điều hướng chính">
        <a href="#overview">Trang chủ</a>
        <a href="#knowledge" aria-current={active === 'articles' ? 'page' : undefined}>
          Kiến thức
        </a>
        <a
          href="#knowledge?tab=facilities"
          aria-current={active === 'facilities' ? 'page' : undefined}
        >
          Cơ sở y tế
        </a>
        {viewer && (
          <>
            <a href="#health">Sức khỏe</a>
            <a href="#lifestyle">Lối sống</a>
          </>
        )}
      </nav>
      {viewer ? (
        <a href="#accounts" className="knowledge-viewer">
          <span className="knowledge-avatar">
            <img src={accountIcon} alt="" width={16} height={16} />
          </span>
          <span>{viewer.displayName}</span>
        </a>
      ) : (
        <div className="knowledge-account-links">
          <a href="#accounts" className="knowledge-button knowledge-button-secondary">
            Đăng nhập
          </a>
          <a href="#accounts" className="knowledge-button">
            Đăng ký
          </a>
        </div>
      )}
    </header>
  );
}
