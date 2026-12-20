import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import type { ArticleDraft } from '@health/contracts';
import {
  createAuthoringArticle,
  updateAuthoringArticle,
  submitAuthoringArticle,
  type ArticleDraftInput,
} from './authoring-api';
import { DraftSaveSession } from './authoring-mutations';
import {
  articleError,
  articleHasChanges,
  canManageDraft,
  articleFields,
  emptyArticleFields,
  validateArticle,
  type ArticleFields,
  type ArticleFieldErrors,
} from './article-editor';
import { authoringArticleHref, authoringListHref } from './authoring-navigation';
import { authoringStatusLabels } from './authoring-state';

export function ArticleDraftForm({
  article,
  onSaved,
  onSubmitted,
}: {
  article?: ArticleDraft;
  onSaved: (article: ArticleDraft) => void;
  onSubmitted?: (article: ArticleDraft) => void;
}) {
  const [fields, setFields] = useState<ArticleFields>(() =>
    article ? articleFields(article) : { ...emptyArticleFields },
  );
  const [errors, setErrors] = useState<ArticleFieldErrors>({});
  const [failure, setFailure] = useState<ReturnType<typeof articleError> | null>(null);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitFailure, setSubmitFailure] = useState(false);
  const session = useRef(new DraftSaveSession<ArticleDraft, ArticleDraftInput>(article?.id));
  const request = useRef<AbortController | null>(null);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => () => request.current?.abort(), []);
  const blocked =
    failure?.status === 401 ||
    failure?.status === 404 ||
    failure?.code === 'ACCESS_DENIED' ||
    failure?.code === 'CONTENT_CHANGED' ||
    failure?.code === 'CONTENT_NOT_EDITABLE' ||
    failure?.code === 'CONTENT_NOT_SUBMITTABLE';
  const changed = !article || articleHasChanges(fields, article);
  const canSubmit = !article || canManageDraft(article.reviewStatus);
  function field(key: keyof ArticleFields, label: string, limit: number, multiline = false) {
    const id = `article-${key}`;
    const props = {
      id,
      name: key,
      value: fields[key],
      maxLength: limit,
      disabled: saving,
      'aria-invalid': !!errors[key],
      'aria-describedby': errors[key] ? `${id}-error` : undefined,
      'aria-required': !['sourceUpdatedAt', 'copyrightNotes'].includes(key),
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        setFields((current) => ({ ...current, [key]: event.target.value }));
        setErrors((current) => ({ ...current, [key]: undefined }));
      },
    };
    return (
      <div className="article-draft-field">
        <label htmlFor={id}>{label}</label>
        {multiline ? (
          <textarea {...props} rows={key === 'content' ? 4 : 2} />
        ) : (
          <input
            {...props}
            type="text"
            placeholder={key === 'sourceUpdatedAt' ? 'dd/mm/yyyy' : 'Nhập thông tin'}
          />
        )}
        {errors[key] && (
          <p id={`${id}-error`} className="article-field-error">
            {errors[key]}
          </p>
        )}
      </div>
    );
  }
  return (
    <>
      <div className="authoring-heading">
        <a className="article-back" href={authoringListHref}>
          ← Về danh sách
        </a>
        <h1>{article ? 'Sửa bài viết' : 'Tạo bài viết'}</h1>
        <p>{article?.title ?? 'Nhập nội dung và nguồn tham khảo.'}</p>
      </div>
      <div className="article-status-row">
        <span className="article-status-badge">
          {article ? authoringStatusLabels[article.reviewStatus] : 'Nháp'}
        </span>
        <p>Chỉ phiên bản đã đáp ứng điều kiện phê duyệt mới được công khai hoặc sử dụng.</p>
      </div>
      {article?.reviewStatus === 'APPROVED' && (
        <p className="authoring-note" role="status">
          Bài vẫn được công khai khi mở hoặc hủy chỉnh sửa. Lưu thành công sẽ chuyển bài về Nháp,
          tạm ẩn khỏi tra cứu cho đến khi được duyệt lại và ngừng dùng nội dung cũ làm nguồn
          trả lời. Bạn cần gửi duyệt sau khi lưu.
        </p>
      )}
      {article && !changed && <p role="status">Chưa có thay đổi để lưu.</p>}
      <form
        ref={form}
        className="article-draft-form"
        noValidate
        aria-busy={saving}
        onSubmit={async (event) => {
          event.preventDefault();
          if (request.current || blocked) return;
          const validation = validateArticle(fields, article);
          setErrors(validation.errors);
          if (Object.keys(validation.errors).length) {
            requestAnimationFrame(() =>
              form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
            );
            return;
          }
          const submit =
            (event.nativeEvent as SubmitEvent).submitter?.getAttribute('data-intent') === 'submit';
          if ((!submit && !changed) || (submit && !canSubmit)) return;
          const controller = new AbortController();
          request.current = controller;
          setSaving(true);
          setFailure(null);
          try {
            const result = await session.current.run(
              validation.input,
              submit,
              {
                save: (id, input, signal) =>
                  article && !articleHasChanges(fields, article) && !session.current.saved
                    ? Promise.resolve({ data: article })
                    : id
                      ? updateAuthoringArticle(id, input, signal)
                      : createAuthoringArticle(input, signal),
                submit: submitAuthoringArticle,
              },
              controller.signal,
              (stage) => setSubmitting(stage === 'submit'),
            );
            if (!controller.signal.aborted) (submit && onSubmitted ? onSubmitted : onSaved)(result);
          } catch (error) {
            if (!controller.signal.aborted) {
              setFailure(articleError(error));
              setSubmitFailure(session.current.stage === 'submit');
            }
          } finally {
            if (!controller.signal.aborted) {
              request.current = null;
              setSaving(false);
            }
          }
        }}
      >
        <div className="article-draft-card">
          <div className="article-field-row">
            {field('title', 'Tiêu đề *', 300)}
            {field('topic', 'Chủ đề *', 200)}
          </div>
          {field('content', 'Nội dung bài viết *', 30000, true)}
          <div className="article-field-row">
            {field('sourceName', 'Tên nguồn *', 200)}
            {field('sourceUrl', 'Liên kết nguồn *', 2000)}
          </div>
          {field('sourceUpdatedAt', 'Ngày cập nhật nguồn (không bắt buộc)', 10)}
          {field('copyrightNotes', 'Ghi chú bản quyền (không bắt buộc)', 3000, true)}
          <p className="article-field-hint">
            * Trường bắt buộc. Ngày xác minh do quy trình phê duyệt ghi nhận.
          </p>
        </div>
        {Object.keys(errors).some((key) => errors[key as keyof ArticleFields]) && (
          <p role="alert" className="article-field-error">
            Vui lòng kiểm tra các trường được đánh dấu.
          </p>
        )}
        {failure && (
          <div className="article-save-error" role="alert">
            <strong>{submitFailure ? 'Chưa gửi được để duyệt' : 'Chưa lưu được bài viết'}</strong>
            {submitFailure && <p>Bản nháp đã được lưu. Nội dung bạn nhập vẫn được giữ.</p>}
            <p>{failure.message}</p>
            {failure.requestId && <p>Mã yêu cầu: {failure.requestId}</p>}
            {failure.status === 401 && (
              <a className="article-back" href="#login">
                Đăng nhập lại
              </a>
            )}
            {session.current.id && (
              <a className="article-back" href={authoringArticleHref(session.current.id)}>
                Xem bản hiện tại
              </a>
            )}
          </div>
        )}
        <div className="article-draft-actions">
          <button type="submit" disabled={saving || blocked || !changed}>
            {saving && !submitting ? 'Đang lưu nháp…' : 'Lưu nháp'}
          </button>
          {canSubmit && (
            <button
              className="authoring-primary"
              type="submit"
              data-intent="submit"
              disabled={saving || blocked}
            >
              {saving && submitting ? 'Đang gửi duyệt…' : 'Gửi duyệt'}
            </button>
          )}
          {article && (
            <a className="article-back" href={authoringArticleHref(article.id)}>
              Hủy chỉnh sửa
            </a>
          )}
        </div>
        {saving && (
          <p role="status">
            {submitting
              ? 'Đang gửi duyệt. Vui lòng chờ máy chủ xác nhận.'
              : 'Đang lưu nháp. Vui lòng chờ máy chủ xác nhận.'}
          </p>
        )}
      </form>
    </>
  );
}
