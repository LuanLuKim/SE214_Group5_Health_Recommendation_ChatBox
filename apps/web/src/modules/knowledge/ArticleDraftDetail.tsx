import type { ArticleDraft } from '@health/contracts';
import { authoringListHref } from './authoring-navigation';
import { authoringDate, authoringStatusLabels } from './authoring-state';
import { safeSourceUrl } from './article-editor';
import { DraftActions } from './DraftActions';

export function ArticleDraftDetail({
  article,
  saved = false,
  submitted = false,
  onSubmitted,
  onDeleted,
  onReload,
}: {
  article: ArticleDraft;
  saved?: boolean;
  submitted?: boolean;
  onSubmitted?: () => void;
  onDeleted?: () => void;
  onReload?: () => void;
}) {
  return (
    <>
      <div className="authoring-heading">
        <a className="article-back" href={authoringListHref}>
          ← Về danh sách
        </a>
        <h1>Chi tiết bài viết</h1>
        <p>{article.title}</p>
      </div>
      <div className="article-status-row">
        <span className="article-status-badge">{authoringStatusLabels[article.reviewStatus]}</span>
        <p>Chỉ phiên bản đã đáp ứng điều kiện phê duyệt mới được công khai hoặc sử dụng.</p>
      </div>
      {submitted && article.reviewStatus === 'PENDING_REVIEW' && (
        <div className="authoring-note" role="status">
          <strong>Đã gửi duyệt</strong>
          <p>Máy chủ đã xác nhận trạng thái Chờ duyệt.</p>
        </div>
      )}
      {saved && !submitted && article.reviewStatus === 'DRAFT' && (
        <div className="authoring-note" role="status">
          <strong>Đã lưu nháp</strong>
          <p>Máy chủ đã xác nhận lưu bài viết.</p>
        </div>
      )}
      <article aria-label="Chi tiết bài viết biên tập" className="article-draft-card">
        <dl className="article-detail-fields">
          <div className="article-field-row">
            <div>
              <dt>Tiêu đề</dt>
              <dd>{article.title}</dd>
            </div>
            <div>
              <dt>Chủ đề</dt>
              <dd>{article.topic}</dd>
            </div>
          </div>
          <div>
            <dt>Nội dung bài viết</dt>
            <dd className="article-plain-content">{article.content}</dd>
          </div>
          <div className="article-field-row">
            <div>
              <dt>Tên nguồn</dt>
              <dd>{article.sourceName || 'Chưa có nguồn'}</dd>
            </div>
            <div>
              <dt>Liên kết nguồn</dt>
              <dd>
                {safeSourceUrl(article.sourceUrl) ? (
                  <a href={article.sourceUrl} target="_blank" rel="noopener noreferrer">
                    {article.sourceUrl}
                  </a>
                ) : (
                  article.sourceUrl || 'Chưa có liên kết'
                )}
              </dd>
            </div>
          </div>
          <div className="article-field-row">
            <div>
              <dt>Ngày cập nhật nguồn</dt>
              <dd>
                {article.sourceUpdatedAt
                  ? authoringDate(article.sourceUpdatedAt)
                  : 'Chưa có ngày cập nhật nguồn'}
              </dd>
            </div>
            <div>
              <dt>Ngày xác minh</dt>
              <dd>{article.verifiedAt ? authoringDate(article.verifiedAt) : 'Chưa xác minh'}</dd>
            </div>
          </div>
          <div>
            <dt>Ghi chú bản quyền</dt>
            <dd className="article-plain-content">
              {article.copyrightNotes || 'Chưa có ghi chú bản quyền'}
            </dd>
          </div>
        </dl>
      </article>
      <DraftActions
        key={`${article.id}:${article.revision}`}
        kind="article"
        id={article.id}
        title={article.title}
        status={article.reviewStatus}
        {...(onSubmitted ? { onSubmitted } : {})}
        {...(onDeleted ? { onDeleted } : {})}
        {...(onReload ? { onReload } : {})}
      />
    </>
  );
}
