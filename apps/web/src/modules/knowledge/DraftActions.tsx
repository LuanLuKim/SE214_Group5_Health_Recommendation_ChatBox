import { useEffect, useRef, useState } from 'react';
import type { ReviewStatus } from '@health/contracts';
import { canEditArticle, canManageDraft } from './article-editor';
import {
  deleteAuthoringContent,
  submitAuthoringArticle,
  submitAuthoringTemplate,
  type AuthoringKind,
} from './authoring-api';
import { authoringArticleHref, authoringTemplateHref } from './authoring-navigation';
import { mutationError } from './authoring-mutations';
import { ApiError } from '../../lib/api';

export function DraftActions({
  kind,
  id,
  title,
  status,
  onSubmitted,
  onDeleted,
  onReload,
}: {
  kind: AuthoringKind;
  id: string;
  title: string;
  status: ReviewStatus;
  onSubmitted?: () => void;
  onDeleted?: () => void;
  onReload?: () => void;
}) {
  const [busy, setBusy] = useState<'submit' | 'delete' | null>(null);
  const [failure, setFailure] = useState<ReturnType<typeof mutationError> | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (deleteOpen) dialog.current?.showModal();
    else dialog.current?.close();
  }, [deleteOpen]);
  const detailHref = kind === 'article' ? authoringArticleHref(id) : authoringTemplateHref(id);
  async function run(action: 'submit' | 'delete') {
    if (!canManageDraft(status) || request.current || failure?.blocked || submitted || deleted)
      return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(action);
    setFailure(null);
    try {
      if (action === 'delete') {
        await deleteAuthoringContent(kind, id, controller.signal);
        if (!controller.signal.aborted) {
          setDeleted(true);
          dialog.current?.close();
          onDeleted?.();
        }
      } else {
        const result = await (kind === 'article'
          ? submitAuthoringArticle(id, controller.signal)
          : submitAuthoringTemplate(id, controller.signal));
        if (result.data?.id !== id || result.data.reviewStatus !== 'PENDING_REVIEW')
          throw new Error('Missing submit confirmation');
        if (!controller.signal.aborted) {
          setSubmitted(true);
          onSubmitted?.();
        }
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setFailure(mutationError(error));
        setNeedsLogin(error instanceof ApiError && error.status === 401);
      }
    } finally {
      if (!controller.signal.aborted) {
        request.current = null;
        setBusy(null);
      }
    }
  }
  if (!(kind === 'article' ? canEditArticle(status) : canManageDraft(status))) return null;
  function errorMessage() {
    return (
      failure && (
        <div className="article-save-error" role="alert">
          <strong>{deleteOpen ? 'Không thể xóa bản nháp' : 'Chưa gửi được để duyệt'}</strong>
          <p>{failure.message}</p>
          {failure.requestId && <p>Mã yêu cầu: {failure.requestId}</p>}
          <button
            type="button"
            disabled={!!busy}
            onClick={() => {
              dialog.current?.close();
              if (onReload) onReload();
              else window.location.href = detailHref;
            }}
          >
            Tải lại bản hiện tại
          </button>
          {needsLogin && (
            <a className="article-back" href="#login">
              Đăng nhập lại
            </a>
          )}
        </div>
      )
    );
  }
  return (
    <>
      {submitted && (
        <p className="authoring-note" role="status">
          Đã gửi duyệt. Nội dung đang chờ phê duyệt.
        </p>
      )}
      {deleted && (
        <p className="authoring-note" role="status">
          Đã xóa bản nháp.
        </p>
      )}
      {!deleteOpen && errorMessage()}
      <div className="article-draft-actions">
        {!busy && !failure?.blocked && !submitted && !deleted && (
          <a
            className="authoring-action"
            href={
              kind === 'article' ? authoringArticleHref(id, true) : authoringTemplateHref(id, true)
            }
          >
            Sửa nội dung
          </a>
        )}
        {canManageDraft(status) && (
          <>
            <button
              className="authoring-primary"
              type="button"
              disabled={!!busy || !!failure?.blocked || submitted || deleted}
              onClick={() => void run('submit')}
            >
              {busy === 'submit' ? 'Đang gửi duyệt…' : 'Gửi duyệt'}
            </button>
            <button
              type="button"
              disabled={!!busy || !!failure?.blocked || submitted || deleted}
              onClick={() => {
                setFailure(null);
                setDeleteOpen(true);
              }}
            >
              Xóa bản nháp
            </button>
          </>
        )}
      </div>
      {canManageDraft(status) && (
        <dialog
          ref={dialog}
          className="authoring-delete-dialog"
          aria-labelledby="delete-draft-title"
          aria-describedby="delete-draft-description"
          onClose={() => {
            setDeleteOpen(false);
            setFailure(null);
          }}
          onCancel={(event) => {
            if (busy) event.preventDefault();
          }}
        >
          <h2 id="delete-draft-title">Xóa bản nháp này?</h2>
          <strong>{title}</strong>
          <p id="delete-draft-description">
            Chỉ bản nháp đủ điều kiện mới có thể xóa. Bạn sẽ không thể khôi phục bản nháp sau khi
            xóa.
          </p>
          {deleteOpen && errorMessage()}
          <div className="article-draft-actions">
            <button
              type="button"
              autoFocus
              disabled={!!busy}
              onClick={() => {
                dialog.current?.close();
                setFailure(null);
              }}
            >
              Hủy
            </button>
            <button
              className="authoring-danger"
              type="button"
              disabled={!!busy || !!failure?.blocked}
              onClick={() => void run('delete')}
            >
              {busy === 'delete' ? 'Đang xóa…' : 'Xác nhận xóa'}
            </button>
          </div>
        </dialog>
      )}
    </>
  );
}
