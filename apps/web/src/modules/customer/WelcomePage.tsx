import { useEffect } from 'react';
import { useCustomerAccount } from '../../components/CustomerAccountMenu';
import { CustomerNavigation } from '../../components/CustomerHeader';
import { roleLandingView } from '../../routes';
import landscape from '../../assets/customer/morning.svg';
import './welcome.css';

const actions = [
  {
    title: 'Kiến thức sức khỏe',
    detail: 'Đọc bài viết về dinh dưỡng, giấc ngủ và vận động.',
    href: '#knowledge',
    icon: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  },
  {
    title: 'Tìm cơ sở y tế',
    detail: 'Tra cứu theo tên, chuyên khoa hoặc tỉnh thành.',
    href: '#knowledge?tab=facilities',
    icon: 'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0ZM12 7v6m-3-3h6',
  },
  {
    title: 'Theo dõi chỉ số',
    detail: 'Đăng nhập để ghi lại cân nặng và theo dõi giấc ngủ.',
    href: '#login?next=health',
    icon: 'M2 12h5l3-9 4 18 3-9h5',
  },
];

export default function WelcomePage() {
  const account = useCustomerAccount();
  useEffect(() => {
    if (account.session) {
      window.location.replace(`#${roleLandingView(account.session.roles)}`);
    }
  }, [account.session]);

  return (
    <div className="welcome customer-page">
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
      <CustomerNavigation active="home" account={account} />
      <main id="main-content" tabIndex={-1}>
        <section className="welcome-hero" aria-labelledby="welcome-title">
          <div>
            <h1 id="welcome-title">
              Chăm sóc sức khỏe
              <br />
              mỗi ngày
            </h1>
            <p>
              Trò chuyện với trợ lý AI bằng tiếng Việt để tìm hiểu về sức khỏe và xây dựng thói quen
              phù hợp với bạn.
            </p>
            <a className="welcome-chat" href="#login?next=chat">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M21 11.5a9 9 0 0 1-9 9 10 10 0 0 1-4-.9L3 21l1.4-5A9 9 0 1 1 21 11.5Z" />
                <path d="M8 11.5h.2m3.7 0h.2m3.7 0h.2" strokeWidth="2.6" />
              </svg>
              Đăng nhập để trò chuyện
            </a>
          </div>
          <img src={landscape} width="660" height="420" alt="" />
        </section>
        <nav className="welcome-actions" aria-label="Khám phá các tiện ích">
          {actions.map(({ title, href, detail, icon }) => (
            <a href={href} key={href}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={icon} />
              </svg>
              <div>
                <strong>{title}</strong>
                <span>{detail}</span>
              </div>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M5 12h14m-6-6 6 6-6 6" />
              </svg>
            </a>
          ))}
        </nav>
      </main>
      <footer>Thông tin chỉ mang tính tham khảo, không thay thế chẩn đoán y khoa.</footer>
    </div>
  );
}
