import {
  CustomerAccountMenu,
  useCustomerAccount,
} from '../../components/CustomerAccountMenu';

const brandIcon = new URL('./assets/brand-plus.svg', import.meta.url).href;

export function KnowledgeHeader({ active }: { active: 'articles' | 'facilities' }) {
  const account = useCustomerAccount();

  return (
    <header className={`knowledge-header${account.session ? ' knowledge-header-signed-in' : ''}`}>
      <a className="knowledge-brand" href="#overview" aria-label="Sức khỏe AI · Trang chủ">
        <span className="knowledge-brand-mark">
          <img
            src={brandIcon}
            alt=""
            width={24}
            height={24}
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
        {account.session && (
          <>
            <a href="#health">Sức khỏe</a>
            <a href="#lifestyle">Lối sống</a>
          </>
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
