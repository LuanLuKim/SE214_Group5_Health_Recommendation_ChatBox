import type { Dispatch } from 'react';
import {
  authoringArticleHref,
  authoringTemplateHref,
  newArticleHref,
  newTemplateHref,
} from './authoring-navigation';
import {
  authoringDate,
  authoringDescription,
  authoringStatusLabels,
  visibleAuthoringItems,
  type AuthoringAction,
  type AuthoringFilter,
  type AuthoringState,
} from './authoring-state';

const filters: AuthoringFilter[] = ['ALL', 'DRAFT', 'PENDING_REVIEW', 'APPROVED', 'RETURNED'];

export function AuthoringList({
  state,
  dispatch,
}: {
  state: AuthoringState;
  dispatch: Dispatch<AuthoringAction>;
}) {
  const ready = state.status === 'ready';
  const items = visibleAuthoringItems(state);
  return (
    <>
      <div className="authoring-heading">
        <h1>Bài viết và mẫu kế hoạch</h1>
        <p>Quản lý nội dung trong không gian Chuyên gia nội dung.</p>
      </div>
      <div className="authoring-create" aria-label="Tạo nội dung">
        {ready ? (
          <a className="authoring-action authoring-primary" href={newArticleHref}>
            Tạo bài viết
          </a>
        ) : (
          <button type="button" className="authoring-primary" disabled>
            Tạo bài viết
          </button>
        )}
        {ready ? (
          <a className="authoring-action" href={newTemplateHref}>
            Tạo mẫu kế hoạch
          </a>
        ) : (
          <button type="button" disabled>
            Tạo mẫu kế hoạch
          </button>
        )}
      </div>
      <div className="authoring-filters" role="group" aria-label="Lọc theo trạng thái">
        {filters.map((filter) => (
          <button
            type="button"
            key={filter}
            aria-pressed={state.filter === filter}
            disabled={!ready}
            onClick={() => dispatch({ type: 'filter', filter })}
          >
            {filter === 'ALL' ? 'Tất cả' : authoringStatusLabels[filter]}
          </button>
        ))}
      </div>
      <section aria-label="Danh sách nội dung biên tập" aria-busy={state.status === 'loading'}>
        {state.status === 'loading' ? (
          <div className="authoring-state" role="status">
            <h2>Đang tải nội dung…</h2>
            <p>Vui lòng chờ trong giây lát.</p>
          </div>
        ) : !ready ? (
          <div className="authoring-state" role="alert">
            <h2>
              {state.status === 'forbidden'
                ? 'Không đủ quyền'
                : state.status === 'unauthenticated'
                  ? 'Cần đăng nhập'
                  : 'Không thể tải nội dung'}
            </h2>
            <p>{state.message}</p>
            {state.requestId && (
              <p className="authoring-request-id">Mã yêu cầu: {state.requestId}</p>
            )}
            {state.status === 'unauthenticated' ? (
              <a className="authoring-action" href="#login">
                Đăng nhập
              </a>
            ) : state.status === 'forbidden' ? (
              <a className="authoring-action" href="#knowledge">
                Tra cứu kiến thức
              </a>
            ) : (
              <button type="button" onClick={() => dispatch({ type: 'retry' })}>
                Thử lại
              </button>
            )}
          </div>
        ) : items.length === 0 ? (
          <div className="authoring-state" role="status">
            <h2>{state.filter === 'ALL' ? 'Chưa có nội dung' : 'Không có nội dung phù hợp'}</h2>
            <p>
              {state.filter === 'ALL'
                ? 'Danh sách bài viết và mẫu kế hoạch đang trống.'
                : 'Thử chọn trạng thái khác để xem nội dung.'}
            </p>
          </div>
        ) : (
          <table className="authoring-table">
            <caption className="authoring-sr-only">
              Bài viết và mẫu kế hoạch theo trạng thái đã chọn
            </caption>
            <thead>
              <tr>
                <th scope="col">Nội dung</th>
                <th scope="col">Trạng thái</th>
                <th scope="col">Cập nhật</th>
                <th scope="col">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={`${item.kind}:${item.content.id}`}>
                  <td>
                    <strong>
                      {item.kind === 'article' ? (
                        <a href={authoringArticleHref(item.content.id)}>{item.content.title}</a>
                      ) : (
                        <a href={authoringTemplateHref(item.content.id)}>{item.content.title}</a>
                      )}
                    </strong>
                    <small>{authoringDescription(item)}</small>
                  </td>
                  <td>{authoringStatusLabels[item.content.reviewStatus] ?? 'Chưa xác định'}</td>
                  <td>
                    <time dateTime={item.content.updatedAt}>
                      {authoringDate(item.content.updatedAt)}
                    </time>
                  </td>
                  <td>
                    {item.kind === 'article' ? (
                      <a className="authoring-detail" href={authoringArticleHref(item.content.id)}>
                        Xem chi tiết <span aria-hidden="true">→</span>
                      </a>
                    ) : (
                      <a className="authoring-detail" href={authoringTemplateHref(item.content.id)}>
                        Xem chi tiết <span aria-hidden="true">→</span>
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <aside className="authoring-note">
        <strong>Điều kiện công khai</strong>
        <p>Chỉ phiên bản đã đáp ứng điều kiện phê duyệt mới được công khai hoặc sử dụng.</p>
      </aside>
    </>
  );
}
