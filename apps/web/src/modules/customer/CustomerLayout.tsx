import type { ReactNode } from 'react';
import { CustomerHeader, type CustomerSection } from '../../components/CustomerHeader';
import { CustomerShellContext, useInsideCustomerShell } from '../../lib/session-context';

export function CustomerLayout({
  active,
  children,
}: {
  active: CustomerSection;
  children: ReactNode;
}) {
  const insideShell = useInsideCustomerShell();
  if (insideShell) {
    return <>{children}</>;
  }

  return (
    <CustomerShellContext.Provider value={true}>
      <div className="customer-page">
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
        <CustomerHeader active={active} />
        {children}
        <footer className="customer-footer">
          <div className="customer-footer-brand-block">
            <a className="customer-footer-brand" href="#home">
              <span className="customer-footer-mark">
                <img
                  src={new URL('../../assets/customer/footer-plus.svg', import.meta.url).href}
                  alt=""
                />
              </span>
              <span>Sức khỏe AI</span>
            </a>
            <p>SE214 · NHÓM 5</p>
          </div>
          <p>Thông tin hỗ trợ tham khảo lối sống, không thay thế chẩn đoán y khoa.</p>
          <p>© Trợ lý Sức khỏe AI · Đồng hành cùng bạn mỗi ngày.</p>
        </footer>
      </div>
    </CustomerShellContext.Provider>
  );
}
