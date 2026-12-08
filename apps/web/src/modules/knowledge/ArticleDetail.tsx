import Markdown from 'react-markdown';
import { ArticleDataLabel } from './ArticleDataLabel';
import { articleDate, BookIcon } from './ArticleList';
import { useArticle, type ArticleDetailState } from './useArticle';

export function sourceHref(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : undefined;
  } catch {
    return undefined;
  }
}

export function ArticleDetailView({
  state,
  retry,
}: {
  state: ArticleDetailState;
  retry: () => void;
}) {
  const article = state.status === 'ready' ? state.response.data : undefined;
  const source = article ? sourceHref(article.source.url) : undefined;

  return (
    <section className="knowledge-detail" aria-labelledby="heading-knowledge">
      <a href="#knowledge" className="knowledge-back">
        ← Về danh sách kiến thức
      </a>
      <div className="knowledge-title">
        <p className="knowledge-breadcrumb">
          <a href="#overview">Trang chủ</a> / <a href="#knowledge">Kiến thức</a>
        </p>
        <div className="knowledge-title-row">
          <BookIcon />
          <h1 id="heading-knowledge">{article?.title ?? 'Bài viết sức khỏe'}</h1>
        </div>
        {state.status === 'ready' && article && (
          <ArticleDataLabel
            title={article.title}
            status={state.response.meta?.status}
            isSynthetic={article.isSynthetic}
          />
        )}
      </div>
      {state.status === 'ready' && article ? (
        <div className="knowledge-detail-columns">
          <article className="knowledge-content" aria-label="Nội dung bài viết">
            <div className="knowledge-markdown">
              <Markdown
                skipHtml
                components={{
                  h1: 'h2',
                  a: ({ href, children }) =>
                    href ? (
                      <a href={href} target="_blank" rel="noopener noreferrer">
                        {children}
                      </a>
                    ) : (
                      <span>{children}</span>
                    ),
                }}
              >
                {article.content}
              </Markdown>
            </div>
            <p className="knowledge-disclaimer">
              Thông tin chỉ để tham khảo và không thay thế tư vấn của nhân viên y tế.
            </p>
          </article>
          <aside className="knowledge-source" aria-labelledby="article-source-heading">
            <h2 id="article-source-heading">Thông tin bài viết</h2>
            <dl>
              <div>
                <dt>Chủ đề</dt>
                <dd>{article.topic}</dd>
              </div>
              <div>
                <dt>Nguồn gốc</dt>
                <dd>{article.source.name}</dd>
              </div>
              <div>
                <dt>Liên kết nguồn</dt>
                <dd>
                  {source ? (
                    <a href={source} target="_blank" rel="noopener noreferrer">
                      {article.source.url}
                    </a>
                  ) : (
                    article.source.url
                  )}
                </dd>
              </div>
              <div>
                <dt>Ngày cập nhật</dt>
                <dd>
                  <time dateTime={article.updatedAt}>{articleDate(article.updatedAt)}</time>
                </dd>
              </div>
              <div>
                <dt>Ngày xác minh</dt>
                <dd>
                  <time dateTime={article.source.verifiedAt}>
                    {articleDate(article.source.verifiedAt, 'Chưa có ngày xác minh')}
                  </time>
                </dd>
              </div>
            </dl>
          </aside>
        </div>
      ) : state.status === 'loading' ? (
        <div className="knowledge-state knowledge-detail-state" role="status">
          <h2>Đang tải thông tin…</h2>
          <p>Đang mở nội dung bạn đã chọn.</p>
          <div className="knowledge-skeleton" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
        </div>
      ) : state.status === 'not-found' ? (
        <div className="knowledge-state knowledge-state-error knowledge-detail-state" role="alert">
          <h2>Không tìm thấy bài viết</h2>
          <p>
            Bài viết không tồn tại hoặc không còn được công bố. Quay về danh sách kiến thức để xem
            các bài hiện đang được duyệt.
          </p>
          <a href="#knowledge" className="knowledge-button">
            Về danh sách
          </a>
        </div>
      ) : (
        <div className="knowledge-state knowledge-state-error knowledge-detail-state" role="alert">
          <h2>Chưa mở được nội dung</h2>
          <p>Bạn có thể thử lại hoặc quay về danh sách.</p>
          <button type="button" className="knowledge-button" onClick={retry}>
            Thử lại
          </button>
        </div>
      )}
    </section>
  );
}

export function ArticleDetail({ id }: { id: string }) {
  const { state, retry } = useArticle(id);
  return <ArticleDetailView state={state} retry={retry} />;
}
