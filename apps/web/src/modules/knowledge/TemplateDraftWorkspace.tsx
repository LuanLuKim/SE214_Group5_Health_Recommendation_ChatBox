import { useEffect, useState } from 'react';
import type { TemplateDraft } from '@health/contracts';
import { getAuthoringTemplate } from './authoring-api';
import { canEditArticle } from './article-editor';
import { templateError } from './template-editor';
import { TemplateDraftDetail } from './TemplateDraftDetail';
import { TemplateDraftForm } from './TemplateDraftForm';
import { authoringListHref } from './authoring-navigation';

export function TemplateDraftWorkspace({
  id,
  edit,
  saved,
  onSaved,
  submitted = false,
  onSubmitted,
  onDeleted,
}: {
  id: string;
  edit: boolean;
  saved: boolean;
  onSaved: (template: TemplateDraft) => void;
  submitted?: boolean;
  onSubmitted?: (template: TemplateDraft) => void;
  onDeleted?: () => void;
}) {
  const [template, setTemplate] = useState<TemplateDraft | null>(null);
  const [failure, setFailure] = useState<ReturnType<typeof templateError> | null>(null);
  const [retry, setRetry] = useState(0);
  const [didSubmit, setDidSubmit] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setTemplate(null);
    setFailure(null);
    void getAuthoringTemplate(id, controller.signal)
      .then(({ data }) => {
        if (!controller.signal.aborted) setTemplate(data);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setFailure(templateError(error));
      });
    return () => controller.abort();
  }, [id, retry]);
  if (failure)
    return (
      <div className="authoring-state" role="alert">
        <h1>
          {failure.status === 404
            ? 'Không tìm thấy mẫu kế hoạch'
            : failure.status === 401
              ? 'Cần đăng nhập'
              : failure.status === 403
                ? 'Không đủ quyền'
                : 'Không thể tải mẫu kế hoạch'}
        </h1>
        <p>{failure.message}</p>
        {failure.requestId && <p>Mã yêu cầu: {failure.requestId}</p>}
        {failure.status === 401 ? (
          <a className="authoring-action" href="#login">
            Đăng nhập
          </a>
        ) : (
          failure.status !== 403 &&
          failure.status !== 404 && (
            <button type="button" onClick={() => setRetry((value) => value + 1)}>
              Thử lại
            </button>
          )
        )}
        <a className="article-back" href={authoringListHref}>
          ← Về danh sách
        </a>
      </div>
    );
  if (!template)
    return (
      <div className="authoring-state" role="status">
        <h2>Đang tải mẫu kế hoạch…</h2>
      </div>
    );
  if (edit && canEditArticle(template.reviewStatus))
    return (
      <TemplateDraftForm
        template={template}
        onSaved={onSaved}
        {...(onSubmitted ? { onSubmitted } : {})}
      />
    );
  return (
    <>
      {edit && (
        <p role="alert" className="authoring-note">
          Mẫu kế hoạch không ở trạng thái được sửa.
        </p>
      )}
      <TemplateDraftDetail
        template={template}
        saved={saved}
        submitted={submitted || didSubmit}
        onSubmitted={() => {
          setDidSubmit(true);
          setRetry((value) => value + 1);
        }}
        {...(onDeleted ? { onDeleted } : {})}
        onReload={() => {
          setDidSubmit(false);
          setRetry((value) => value + 1);
        }}
      />
    </>
  );
}
