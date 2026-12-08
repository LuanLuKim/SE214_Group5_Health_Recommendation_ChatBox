import type { Dispatch } from 'react';
import { ArticleDataLabel } from './ArticleDataLabel';
import type { ArticleListAction, ArticleListState } from './article-list-state';
import { articlePagination } from './article-list-state';
import { articleHref } from './navigation';

const bookIcon = new URL('./assets/book.svg', import.meta.url).href;

export function BookIcon() {
  return (
    <span className="knowledge-book" aria-hidden="true">
      <img src={bookIcon} alt="" width={24} height={24} />
    </span>
  );
}

const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

export function articleDate(value: string, fallback = 'Chưa có ngày cập nhật') {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? fallback : dateFormat.format(date);
}

interface ArticleListProps {
  state: ArticleListState;
  dispatch: Dispatch<ArticleListAction>;
}

export function ArticleList({ state, dispatch }: ArticleListProps) {
  const pagination = articlePagination(state.meta);
  return (
    <section
      className="knowledge-results"
      aria-label="Kết quả tra cứu"
      aria-busy={state.status === 'loading'}
    >
      <div aria-live="polite" aria-atomic="true">
        {state.status === 'loading' ? (
          <div className="knowledge-state" role="status">
            <h2>Đang tải kết quả…</h2>
            <p>Đang tìm thông tin phù hợp với lựa chọn của bạn.</p>
            <div className="knowledge-skeleton" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
          </div>
        ) : state.status === 'error' ? (
          <div className="knowledge-state knowledge-state-error" role="alert">
            <h2>Chưa tải được bài viết</h2>
            <p>Từ khóa và bộ lọc vẫn được giữ. Bạn có thể thử lại.</p>
            <button
              type="button"
              className="knowledge-button"
              onClick={() => dispatch({ type: 'retry' })}
            >
              Thử lại
            </button>
          </div>
        ) : state.articles.length === 0 ? (
          <div className="knowledge-state" role="status">
            <h2>Không tìm thấy bài viết</h2>
            <p>Thử đổi từ khóa hoặc chọn chủ đề khác.</p>
          </div>
        ) : (
          <h2>Bài viết đã duyệt</h2>
        )}
      </div>
      {state.status === 'ready' && state.articles.length > 0 && (
        <>
          {state.meta?.status === 'SYNTHETIC_DATA' && (
            <p className="knowledge-fixture-note">
              Dữ liệu thử nghiệm tổng hợp. Bài viết có nhãn [TEST] không phải thông tin y tế thật.
            </p>
          )}
          <ul className="knowledge-articles">
            {state.articles.map((article) => (
              <li key={article.id}>
                <a
                  className="knowledge-article"
                  href={articleHref(article.id)}
                  aria-label={`Đọc bài viết: ${article.title}`}
                >
                  <BookIcon />
                  <div className="knowledge-article-info">
                    <h3>{article.title}</h3>
                    <ArticleDataLabel
                      title={article.title}
                      status={state.meta?.status}
                      isSynthetic={article.isSynthetic}
                    />
                    <p className="knowledge-article-topic">{article.topic}</p>
                    <p className="knowledge-article-source">
                      Nguồn: {article.source.name} · Cập nhật{' '}
                      <time dateTime={article.updatedAt}>{articleDate(article.updatedAt)}</time>
                    </p>
                    <p className="knowledge-article-source">
                      Ngày xác minh:{' '}
                      <time dateTime={article.source.verifiedAt}>
                        {articleDate(article.source.verifiedAt, 'Chưa có ngày xác minh')}
                      </time>
                    </p>
                  </div>
                  <span className="knowledge-read-more">Đọc bài viết →</span>
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
      {state.status === 'ready' && pagination && pagination.totalPages > 1 && (
        <div className="knowledge-pagination" aria-label="Phân trang bài viết">
          <p role="status">
            Trang {pagination.page} / {pagination.totalPages} · {pagination.total} bài viết
          </p>
          <div>
            <button
              type="button"
              className="knowledge-button knowledge-button-secondary"
              disabled={!pagination.hasPrevious}
              onClick={() => dispatch({ type: 'page', direction: 'previous' })}
            >
              ← Trang trước
            </button>
            <button
              type="button"
              className="knowledge-button knowledge-button-secondary"
              disabled={!pagination.hasNext}
              onClick={() => dispatch({ type: 'page', direction: 'next' })}
            >
              Trang sau →
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
