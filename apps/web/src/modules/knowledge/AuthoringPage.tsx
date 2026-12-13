import { useEffect, useState } from 'react';
import { getJson } from '../../lib/api';
import { AuthoringList } from './AuthoringList';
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

export default function AuthoringPage() {
  const { state, dispatch } = useAuthoring();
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
        <a className="authoring-brand" href="#overview">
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
          <a href="#overview">
            <img src={icons.home} alt="" />
            Tổng quan
          </a>
          <a href="#knowledge?tab=authoring" aria-current="page">
            <img src={icons.chat} alt="" />
            Bài viết &amp; mẫu kế hoạch
          </a>
          <a href="#safety">
            <img src={icons.heart} alt="" />
            Quy tắc cảnh báo
          </a>
        </nav>
        <div className="authoring-sidebar-bottom">
          <div className="authoring-disclaimer">
            <img src={icons.shield} alt="" />
            <strong>Sức khỏe của bạn, ưu tiên của tôi</strong>
            <p>AI hỗ trợ tham khảo, không thay thế chẩn đoán y khoa.</p>
          </div>
          <a href="#home">
            <img src={icons.home} alt="" />
            Trang khách hàng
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
          <AuthoringList state={state} dispatch={dispatch} />
        </main>
      </div>
    </div>
  );
}
