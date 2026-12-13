import { useEffect, useState } from 'react';
import type { ArticleDraft } from '@health/contracts';
import { getAuthoringArticle } from './authoring-api';
import { articleError, canEditArticle } from './article-editor';
import { ArticleDraftDetail } from './ArticleDraftDetail';
import { ArticleDraftForm } from './ArticleDraftForm';
import { authoringListHref } from './authoring-navigation';

export function ArticleDraftWorkspace({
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
  onSaved: (article: ArticleDraft) => void;
  submitted?: boolean;
  onSubmitted?: (article: ArticleDraft) => void;
  onDeleted?: () => void;
}) {
  const [article, setArticle] = useState<ArticleDraft | null>(null);
  const [failure, setFailure] = useState<ReturnType<typeof articleError> | null>(null);
  const [retry, setRetry] = useState(0);
  const [didSubmit, setDidSubmit] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setArticle(null);
    setFailure(null);
    void getAuthoringArticle(id, controller.signal)
      .then(({ data }) => {
        if (!controller.signal.aborted) setArticle(data);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setFailure(articleError(error));
      });
    return () => controller.abort();
  }, [id, retry]);
  if (failure)
    return (
      <div className="authoring-state" role="alert">
        <h1>
          {failure.status === 404
            ? 'Không tìm thấy bài viết'
            : failure.status === 401
              ? 'Cần đăng nhập'
              : failure.status === 403
                ? 'Không đủ quyền'
                : 'Không thể tải bài viết'}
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
  if (!article)
    return (
      <div className="authoring-state" role="status">
        <h2>Đang tải bài viết…</h2>
      </div>
    );
  if (edit && canEditArticle(article.reviewStatus))
    return (
      <ArticleDraftForm
        article={article}
        onSaved={onSaved}
        {...(onSubmitted ? { onSubmitted } : {})}
      />
    );
  return (
    <>
      {edit && (
        <p role="alert" className="authoring-note">
          Bài viết không ở trạng thái được sửa.
        </p>
      )}
      <ArticleDraftDetail
        article={article}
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
