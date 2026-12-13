import type { ArticleDraft, ReviewStatus } from '@health/contracts';
import { ApiError } from '../../lib/api';
import type { ArticleDraftInput } from './authoring-api';

export interface ArticleFields {
  title: string;
  topic: string;
  content: string;
  sourceName: string;
  sourceUrl: string;
  sourceUpdatedAt: string;
  copyrightNotes: string;
}
export type ArticleFieldErrors = Partial<Record<keyof ArticleFields, string>>;
export const emptyArticleFields: ArticleFields = {
  title: '',
  topic: '',
  content: '',
  sourceName: '',
  sourceUrl: '',
  sourceUpdatedAt: '',
  copyrightNotes: '',
};
export const canManageDraft = (status: ReviewStatus) => status === 'DRAFT' || status === 'RETURNED';
export const canEditArticle = (status: ReviewStatus) =>
  canManageDraft(status) || status === 'APPROVED';

export function articleHasChanges(fields: ArticleFields, article: ArticleDraft) {
  const current = validateArticle(fields, article).input;
  const original = validateArticle(articleFields(article), article).input;
  return JSON.stringify(current) !== JSON.stringify(original);
}

export function sourceDateField(value: string | null) {
  const date = value?.slice(0, 10);
  return date && /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`
    : '';
}
export function articleFields(article: ArticleDraft): ArticleFields {
  return {
    title: article.title,
    topic: article.topic,
    content: article.content,
    sourceName: article.sourceName,
    sourceUrl: article.sourceUrl,
    sourceUpdatedAt: sourceDateField(article.sourceUpdatedAt),
    copyrightNotes: article.copyrightNotes ?? '',
  };
}
export function safeSourceUrl(value: string) {
  try {
    if (/\s|\\/.test(value) || /^https?:\/\/[^/?#]*@/i.test(value)) return false;
    const url = new URL(value);
    return (
      (url.protocol === 'https:' || url.protocol === 'http:') &&
      !!url.hostname &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}
export function validateArticle(
  fields: ArticleFields,
  original?: Pick<ArticleDraft, 'sourceUpdatedAt'>,
) {
  const errors: ArticleFieldErrors = {};
  const limits = {
    title: 300,
    topic: 200,
    content: 30000,
    sourceName: 200,
    sourceUrl: 2000,
  } as const;
  for (const [key, limit] of Object.entries(limits) as [keyof typeof limits, number][]) {
    if (!fields[key].trim()) errors[key] = 'Vui lòng nhập trường này.';
    else if (fields[key].trim().length > limit) errors[key] = `Tối đa ${limit} ký tự.`;
  }
  const url = fields.sourceUrl.trim();
  if (url && !errors.sourceUrl && !safeSourceUrl(url))
    errors.sourceUrl = 'Nhập URL HTTP/HTTPS, không chứa tài khoản hoặc mật khẩu.';
  if (fields.copyrightNotes.trim().length > 3000) errors.copyrightNotes = 'Tối đa 3000 ký tự.';
  const value = fields.sourceUpdatedAt.trim();
  let sourceUpdatedAt: string | null = null;
  if (value) {
    const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
    const iso = match ? `${match[3]}-${match[2]}-${match[1]}` : '';
    const date = new Date(`${iso}T00:00:00Z`);
    if (
      !match ||
      match[3] === '0000' ||
      Number.isNaN(date.getTime()) ||
      date.toISOString().slice(0, 10) !== iso
    ) {
      errors.sourceUpdatedAt = 'Nhập ngày hợp lệ theo dd/mm/yyyy hoặc để trống.';
    } else
      sourceUpdatedAt =
        original && value === sourceDateField(original.sourceUpdatedAt)
          ? original.sourceUpdatedAt
          : iso;
  }
  const input: ArticleDraftInput = {
    title: fields.title.trim(),
    topic: fields.topic.trim(),
    content: fields.content.trim(),
    sourceName: fields.sourceName.trim(),
    sourceUrl: url,
    sourceUpdatedAt,
    copyrightNotes: fields.copyrightNotes.trim(),
  };
  return { errors, input };
}

export function articleError(error: unknown) {
  if (error instanceof ApiError) {
    const message =
      error.status === 401
        ? 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
        : error.status === 403
          ? 'Không thể thực hiện yêu cầu. Vui lòng kiểm tra quyền truy cập hoặc phiên đăng nhập.'
          : error.status === 404
            ? 'Không tìm thấy bài viết.'
            : error.code === 'CONTENT_CHANGED'
              ? 'Nội dung đã thay đổi. Dữ liệu bạn nhập vẫn được giữ; hãy xem bản hiện tại trước khi sửa tiếp.'
              : error.code === 'CONTENT_NOT_EDITABLE'
                ? 'Bài viết không còn ở trạng thái được sửa. Dữ liệu bạn nhập vẫn được giữ.'
                : error.message;
    return { message, requestId: error.requestId, status: error.status, code: error.code };
  }
  return {
    message:
      'Không thể hoàn tất yêu cầu. Nếu đang lưu, kết quả có thể chưa xác định; hãy kiểm tra danh sách trước khi gửi lại.',
    requestId: undefined,
    status: undefined,
    code: undefined,
  };
}
