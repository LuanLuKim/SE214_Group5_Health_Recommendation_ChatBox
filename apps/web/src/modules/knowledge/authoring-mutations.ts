import { ApiError } from '../../lib/api';
import type { ApiSuccess } from '@health/contracts';

export type MutationStage = 'save' | 'submit';
/** Remember a successful save even when the following submit fails. Retry never creates another draft. */
export class DraftSaveSession<T extends { id: string; reviewStatus: string }, I> {
  id: string | undefined;
  stage: MutationStage = 'save';
  saved: T | undefined;
  private fingerprint: string | undefined;
  constructor(id?: string) {
    this.id = id;
  }
  async run(
    input: I,
    submit: boolean,
    handlers: {
      save: (id: string | undefined, input: I, signal: AbortSignal) => Promise<ApiSuccess<T>>;
      submit: (id: string, signal: AbortSignal) => Promise<ApiSuccess<T>>;
    },
    signal: AbortSignal,
    onStage: (stage: MutationStage) => void,
  ): Promise<T> {
    signal.throwIfAborted();
    const fingerprint = JSON.stringify(input);
    this.stage = 'save';
    onStage('save');
    if (!submit || !this.saved || this.fingerprint !== fingerprint) {
      const result = await handlers.save(this.id, input, signal);
      if (!result.data?.id) throw new Error('Missing saved content');
      this.id = result.data.id;
      this.saved = result.data;
      this.fingerprint = fingerprint;
    }
    signal.throwIfAborted();
    if (!submit) return this.saved;
    this.stage = 'submit';
    onStage('submit');
    const result = await handlers.submit(this.saved.id, signal);
    if (result.data?.id !== this.saved.id || result.data.reviewStatus !== 'PENDING_REVIEW')
      throw new Error('Missing submit confirmation');
    return result.data;
  }
}

export function mutationError(error: unknown) {
  if (!(error instanceof ApiError))
    return {
      message: 'Chưa xác định được kết quả. Vui lòng kiểm tra bản hiện tại trước khi gửi lại.',
      requestId: undefined,
      blocked: true,
    };
  const messages: Record<string, string> = {
    CONTENT_CHANGED: 'Nội dung đã thay đổi. Vui lòng tải lại bản hiện tại trước khi thao tác tiếp.',
    CONTENT_NOT_EDITABLE: 'Nội dung không còn ở trạng thái được sửa hoặc xóa. Vui lòng tải lại.',
    CONTENT_NOT_SUBMITTABLE: 'Nội dung không còn ở trạng thái được gửi duyệt. Vui lòng tải lại.',
    TEMPLATE_IN_USE: 'Mẫu kế hoạch đang được một lộ trình sử dụng nên không thể xóa.',
    INVALID_INPUT:
      'Nội dung đã lưu chưa đủ hoặc không hợp lệ. Hãy sửa đầy đủ nội dung và nguồn trước khi gửi duyệt.',
    CSRF_INVALID: 'Phiên xác thực yêu cầu không hợp lệ. Bạn có thể thử lại để lấy mã xác thực mới.',
  };
  return {
    message:
      error.status === 401
        ? 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
        : error.status === 403 && error.code !== 'CSRF_INVALID'
          ? 'Bạn không có quyền thực hiện thao tác này.'
          : error.status === 404
            ? 'Nội dung không còn tồn tại. Vui lòng quay về danh sách.'
            : (messages[error.code ?? ''] ?? error.message),
    requestId: error.requestId,
    blocked:
      error.status === 401 ||
      error.status === 404 ||
      error.status === 409 ||
      (error.status === 403 && error.code !== 'CSRF_INVALID'),
  };
}
