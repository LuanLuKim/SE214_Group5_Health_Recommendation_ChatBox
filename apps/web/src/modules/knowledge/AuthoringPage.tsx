import { useEffect, useState } from 'react';
import type { ArticleDraft, TemplateDraft } from '@health/contracts';
import { getJson } from '../../lib/api';
import { AuthoringList } from './AuthoringList';
import { ArticleDraftForm } from './ArticleDraftForm';
import { ArticleDraftWorkspace } from './ArticleDraftWorkspace';
import {
  authoringArticleHref,
  authoringTemplateHref,
  authoringRoute,
  authoringListHref,
} from './authoring-navigation';
import { TemplateDraftForm } from './TemplateDraftForm';
import { TemplateDraftWorkspace } from './TemplateDraftWorkspace';
import { useAuthoring } from './useAuthoring';
import './authoring.css';

const icons = {
  plus: new URL('./assets/authoring/plus.svg', import.meta.url).href,
  user: new URL('./assets/authoring/user.svg', import.meta.url).href,
  chev: new URL('./assets/authoring/chev.svg', import.meta.url).href,
  chat: new URL('./assets/authoring/chat.svg', import.meta.url).href,
  heart: new URL('./assets/authoring/heart.svg', import.meta.url).href,
  shield: new URL('./assets/authoring/shield.svg', import.meta.url).href,
  home: new URL('./assets/authoring/home.svg', import.meta.url).href,
};

export function AuthoringWorkspace() {
  const { state, dispatch } = useAuthoring();
  const [route, setRoute] = useState(() =>
    authoringRoute(typeof window === 'undefined' ? '' : window.location.hash),
  );
  const [savedId, setSavedId] = useState<string | null>(null);
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [deletedNotice, setDeletedNotice] = useState(false);
  useEffect(() => {
    const navigate = () => {
      const next = authoringRoute(window.location.hash);
      setRoute(next);
      setSavedId(null);
      setSubmittedId(null);
      setDeletedNotice(false);
      if (next.mode === 'list') dispatch({ type: 'retry' });
      document.getElementById('main-content')?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', navigate);
    return () => window.removeEventListener('hashchange', navigate);
  }, [dispatch]);
  const onSaved = (
    article: ArticleDraft | TemplateDraft,
    isTemplate = false,
    submitted = false,
  ) => {
    // Replace the edit/new history entry so Back cannot replay an already-saved form.
    window.history.replaceState(
      null,
      '',
      isTemplate ? authoringTemplateHref(article.id) : authoringArticleHref(article.id),
    );
    setRoute({ mode: isTemplate ? 'template-detail' : 'detail', id: article.id });
    setSavedId(`${isTemplate ? 'template' : 'article'}:${article.id}`);
    setSubmittedId(submitted ? `${isTemplate ? 'template' : 'article'}:${article.id}` : null);
    dispatch({ type: 'retry' });
    document.getElementById('main-content')?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  };
  const onDeleted = () => {
    window.history.replaceState(null, '', authoringListHref);
    setRoute({ mode: 'list' });
    setSavedId(null);
    setSubmittedId(null);
    setDeletedNotice(true);
    dispatch({ type: 'retry' });
    document.getElementById('main-content')?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  };

  return (
    <div className="authoring-workspace-body">
      {deletedNotice && (
        <div className="authoring-note" role="status">
          <strong>Đã xóa bản nháp</strong>
          <p>Máy chủ đã xác nhận xóa nội dung.</p>
        </div>
      )}
      {route.mode === 'template-detail' || route.mode === 'template-edit' ? (
        <TemplateDraftWorkspace
          key={`${route.mode}:${route.id}`}
          id={route.id}
          edit={route.mode === 'template-edit'}
          saved={savedId === `template:${route.id}`}
          onSaved={(template) => onSaved(template, true)}
          submitted={submittedId === `template:${route.id}`}
          onSubmitted={(template) => onSaved(template, true, true)}
          onDeleted={onDeleted}
        />
      ) : route.mode === 'new-template' && state.status === 'ready' ? (
        <TemplateDraftForm
          onSaved={(template) => onSaved(template, true)}
          onSubmitted={(template) => onSaved(template, true, true)}
        />
      ) : route.mode === 'detail' || route.mode === 'edit' ? (
        <ArticleDraftWorkspace
          key={`${route.mode}:${route.id}`}
          id={route.id}
          edit={route.mode === 'edit'}
          saved={savedId === `article:${route.id}`}
          onSaved={onSaved}
          submitted={submittedId === `article:${route.id}`}
          onSubmitted={(article) => onSaved(article, false, true)}
          onDeleted={onDeleted}
        />
      ) : route.mode === 'new' && state.status === 'ready' ? (
        <ArticleDraftForm
          onSaved={onSaved}
          onSubmitted={(article) => onSaved(article, false, true)}
        />
      ) : (
        <AuthoringList state={state} dispatch={dispatch} />
      )}
    </div>
  );
}

export default function AuthoringPage() {
  const { state } = useAuthoring();
  const [displayName, setDisplayName] = useState('Tài khoản');
  useEffect(() => {
    const controller = new AbortController();
    void getJson<{ displayName: string }>('/api/v1/accounts/me', controller.signal)
      .then(({ data }) => {
        if (
          !controller.signal.aborted &&
          typeof data.displayName === 'string' &&
          data.displayName.trim()
        ) {
          setDisplayName(data.displayName);
        }
      })
      .catch(() => {
        /* The protected content endpoints determine access, not profile availability. */
      });
    return () => controller.abort();
  }, []);
  return (
    <div className="authoring-page">
      <a
        className="skip-link"
        href="#main-content"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById('main-content')?.focus();
        }}
      >
        Đến nội dung chính
      </a>
      <aside className="authoring-sidebar">
        <a className="authoring-brand" href="#expert">
          <span className="authoring-brand-mark">
            <img src={icons.plus} alt="" />
          </span>
          <span>
            Sức khỏe AI<small>SE214 · NHÓM 5</small>
          </span>
        </a>
        <p className="authoring-nav-label">KHÔNG GIAN LÀM VIỆC</p>
        <div className="authoring-workspace-label">
          <img src={icons.user} alt="" />
          <span>
            <strong>Chuyên gia</strong>
            <small>Nội dung sức khỏe</small>
          </span>
          <img src={icons.chev} alt="" />
        </div>
        <nav aria-label="Điều hướng biên tập nội dung">
          <a href="#expert">
            <img src={icons.home} alt="" />
            Tổng quan
          </a>
          <a href={authoringListHref} aria-current="page">
            <img src={icons.chat} alt="" />
            Bài viết &amp; mẫu kế hoạch
          </a>
          <a href="#expert/rules">
            <img src={icons.heart} alt="" />
            Quy tắc cảnh báo
          </a>
          <a href="#expert/review">
            <img src={icons.shield} alt="" />
            Quản trị nội dung
          </a>
        </nav>
        <div className="authoring-sidebar-bottom">
          <div className="authoring-disclaimer">
            <img src={icons.shield} alt="" />
            <strong>Sức khỏe của bạn, ưu tiên của tôi</strong>
            <p>AI hỗ trợ tham khảo, không thay thế chẩn đoán y khoa.</p>
          </div>
          <a href="#knowledge">
            <img src={icons.home} alt="" />
            Tra cứu kiến thức
          </a>
        </div>
      </aside>
      <div className="authoring-workspace">
        <header className="authoring-topbar">
          <span>Chuyên gia / Biên tập bài viết &amp; mẫu kế hoạch</span>
          {state.status === 'ready' && (
            <a className="authoring-profile" href="#accounts">
              <span className="authoring-avatar" aria-hidden="true">
                {displayName.trim().slice(0, 1).toLocaleUpperCase('vi-VN')}
              </span>
              <span>
                <strong>{displayName}</strong>
                <small>Tài khoản</small>
              </span>
              <span aria-hidden="true">⌄</span>
            </a>
          )}
        </header>
        <main id="main-content" className="authoring-main" tabIndex={-1}>
          <AuthoringWorkspace />
        </main>
      </div>
    </div>
  );
}
