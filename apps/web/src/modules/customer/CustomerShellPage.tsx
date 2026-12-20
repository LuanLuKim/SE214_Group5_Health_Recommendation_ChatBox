import WelcomePage from './WelcomePage';
import { useEffect, useState } from 'react';
import { CustomerLayout } from './CustomerLayout';
import { getArticles } from '../../lib/api';
import { articleHref } from '../knowledge/navigation';
import { ArticleDataLabel } from '../knowledge/ArticleDataLabel';

const shortcuts: ReadonlyArray<{
  href: string;
  title: string;
  detail: string;
  path: string;
}> = [
  {
    href: '#health',
    title: 'Hồ sơ và chỉ số',
    detail: 'Ghi cân nặng, giấc ngủ và xem biểu đồ.',
    path: 'M2 12h5l3-8 4 16 3-8h5',
  },
  {
    href: '#lifestyle',
    title: 'Hoạt động hôm nay',
    detail: 'Chọn lộ trình và ghi nhận thói quen.',
    path: 'M5 12l4 4L19 6 M20 12a9 9 0 1 1-7-9',
  },
  {
    href: '#lifestyle?tab=reminders',
    title: 'Nhắc nhở',
    detail: 'Đặt lịch và quản lý giờ nhắc.',
    path: 'M5 10a7 7 0 1 1 14 0v4l2 3H3l2-3z M10 20q2 3 4 0',
  },
  {
    href: '#knowledge?tab=facilities',
    title: 'Cơ sở y tế',
    detail: 'Tìm theo khu vực hoặc chuyên khoa.',
    path: 'M12 22s8-7 8-13a8 8 0 0 0-16 0c0 6 8 13 8 13z M9 9h6m-3-3v6',
  },
];

function ReadingList() {
  const [articles, setArticles] = useState<Awaited<ReturnType<typeof getArticles>> | null>();
  useEffect(() => {
    const controller = new AbortController();
    getArticles({ limit: 3 }, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setArticles(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setArticles(null);
      });
    return () => controller.abort();
  }, []);
  return (
    <section aria-labelledby="home-library" className="home-library">
      <h2 id="home-library">Kiến thức sức khỏe</h2>
      {articles === undefined ? (
        <p role="status">Đang tải bài viết…</p>
      ) : articles === null ? (
        <p role="status">Chưa tải được bài viết. Bạn có thể thử lại trong thư viện.</p>
      ) : articles.data.length === 0 ? (
        <p>Chưa có bài viết đã duyệt.</p>
      ) : (
        articles.data.map((article) => (
          <a className="home-reading" key={article.id} href={articleHref(article.id)}>
            <strong>{article.title}</strong>
            <span>{article.source.name}</span>
            <ArticleDataLabel
              title={article.title}
              isSynthetic={article.isSynthetic}
              status={articles.meta?.status}
            />
          </a>
        ))
      )}
      <a className="home-all" href="#knowledge">
        Xem thư viện bài viết
      </a>
    </section>
  );
}

export default function CustomerShellPage({
  displayName,
  isAuthenticated = Boolean(displayName.trim()),
}: {
  displayName: string;
  isAuthenticated?: boolean;
}) {
  if (!isAuthenticated)
    return (
      <CustomerLayout active="home">
        <WelcomePage />
      </CustomerLayout>
    );
  return (
    <CustomerLayout active="home">
      <main id="main-content" className="customer-shell-main" tabIndex={-1}>
        <div className="home-content">
          <section className="home-welcome">
            <div>
              <p>{displayName.trim() ? 'Xin chào, ' + displayName.trim() : 'Xin chào'}</p>
              <h1>Hôm nay bạn muốn tìm hiểu điều gì?</h1>
              <div className="home-welcome-actions">
                <a className="home-welcome-primary" href="#chat">
                  Trò chuyện với trợ lý
                </a>
                <a className="home-welcome-secondary" href="#chat?view=history">
                  Xem lịch sử
                </a>
              </div>
            </div>
            <img
              className="home-landscape"
              src={new URL('../../assets/customer/morning.svg', import.meta.url).href}
              alt=""
            />
          </section>
          <div className="home-columns">
            <section aria-labelledby="home-tools">
              <h2 id="home-tools">Sức khỏe của bạn</h2>
              {shortcuts.map(({ href, title, detail, path }) => (
                <a key={href} className="home-tool" href={href}>
                  <svg
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d={path} />
                  </svg>
                  <div>
                    <strong>{title}</strong>
                    <span>{detail}</span>
                  </div>
                  <span aria-hidden="true">›</span>
                </a>
              ))}
            </section>
            <ReadingList />
          </div>
        </div>
      </main>
    </CustomerLayout>
  );
}
