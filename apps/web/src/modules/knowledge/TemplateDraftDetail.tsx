import type { TemplateDraft } from '@health/contracts';
import { canEditArticle, safeSourceUrl } from './article-editor';
import { authoringListHref, authoringTemplateHref } from './authoring-navigation';
import { authoringDate, authoringStatusLabels } from './authoring-state';
import { templateGoals } from './template-editor';

export function TemplateDraftDetail({
  template,
  saved = false,
}: {
  template: TemplateDraft;
  saved?: boolean;
}) {
  function value(label: string, text: string) {
    return (
      <div>
        <dt>{label}</dt>
        <dd className="article-plain-content">{text || 'Chưa có thông tin'}</dd>
      </div>
    );
  }
  return (
    <>
      <div className="authoring-heading">
        <a className="article-back" href={authoringListHref}>
          ← Về danh sách
        </a>
        <h1>Chi tiết mẫu kế hoạch</h1>
        <p>{template.title}</p>
      </div>
      <div className="article-status-row">
        <span className="article-status-badge">{authoringStatusLabels[template.reviewStatus]}</span>
        <p>Chỉ phiên bản đã đáp ứng điều kiện phê duyệt mới được công khai hoặc sử dụng.</p>
      </div>
      {saved && (
        <div className="authoring-note" role="status">
          <strong>Đã lưu nháp</strong>
          <p>Máy chủ đã xác nhận lưu mẫu kế hoạch.</p>
        </div>
      )}
      <article className="article-draft-card" aria-label="Chi tiết mẫu kế hoạch biên tập">
        <dl className="article-detail-fields">
          <div className="article-field-row">
            {value('Tiêu đề', template.title)}
            {value('Mục tiêu', templateGoals[template.goal] ?? template.goal)}
          </div>
          {value('Tóm tắt', template.summary)}
          {value('Thời lượng (ngày)', template.durationDays?.toString() ?? '')}
          <div>
            <dt>Hoạt động</dt>
            <dd>
              {template.activities.length ? (
                <ol className="template-detail-activities">
                  {template.activities.map((activity, index) => (
                    <li key={index}>
                      <strong>{activity.title}</strong>
                      <p className="article-plain-content">{activity.description}</p>
                    </li>
                  ))}
                </ol>
              ) : (
                'Chưa có hoạt động'
              )}
            </dd>
          </div>
          <div className="article-field-row">
            {value('Đối tượng không phù hợp', template.notSuitableFor.join('\n'))}
            {value('Dị ứng cần loại trừ', template.excludedAllergens.join('\n'))}
          </div>
          {value('Yêu cầu hồ sơ sức khỏe', template.requiresProfile ? 'Có' : 'Không')}
          {value('Điều kiện áp dụng', template.applicability)}
          {value('Lời nhắc hỏi ý kiến nhân viên y tế', template.advisory)}
          <div className="article-field-row">
            {value('Tên nguồn', template.sourceName)}
            <div>
              <dt>Liên kết nguồn</dt>
              <dd>
                {safeSourceUrl(template.sourceUrl) ? (
                  <a href={template.sourceUrl} target="_blank" rel="noopener noreferrer">
                    {template.sourceUrl}
                  </a>
                ) : (
                  template.sourceUrl || 'Chưa có liên kết'
                )}
              </dd>
            </div>
          </div>
          <div className="article-field-row">
            {value(
              'Ngày cập nhật nguồn',
              template.sourceUpdatedAt ? authoringDate(template.sourceUpdatedAt) : '',
            )}
            {value(
              'Ngày xác minh',
              template.verifiedAt ? authoringDate(template.verifiedAt) : 'Chưa xác minh',
            )}
          </div>
          {value('Ghi chú bản quyền', template.copyrightNotes)}
        </dl>
      </article>
      {canEditArticle(template.reviewStatus) && (
        <div className="article-draft-actions">
          <a
            className="authoring-action authoring-primary"
            href={authoringTemplateHref(template.id, true)}
          >
            Sửa nội dung
          </a>
          <button type="button" disabled title="Chức năng xóa sẽ được bổ sung ở phase 4">
            Xóa bản nháp
          </button>
        </div>
      )}
    </>
  );
}
