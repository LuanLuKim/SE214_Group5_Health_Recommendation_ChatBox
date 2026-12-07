import { useEffect, useState } from 'react';
import { ModulePanel, PendingFeature } from '../../components/ModulePanel';
import { SystemStatistics } from './SystemStatistics';

/** `#health?view=statistics` opens UC-19 (admin); the role-based menu can link straight to it. */
function viewFromHash(): 'overview' | 'statistics' {
  if (typeof window === 'undefined') return 'overview';
  const query = window.location.hash.split('?')[1] ?? '';
  return new URLSearchParams(query).get('view') === 'statistics' ? 'statistics' : 'overview';
}

export default function Page() {
  const [view, setView] = useState(viewFromHash);

  useEffect(() => {
    const onHashChange = () => setView(viewFromHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  return (
    <ModulePanel id="health">
      {view === 'statistics' ? (
        <>
          <a className="secondary-button st-back" href="#health">
            ← Về module Hồ sơ, chỉ số
          </a>
          <SystemStatistics />
        </>
      ) : (
        <>
          <div className="feature-grid">
            <PendingFeature
              title="Hồ sơ & chỉ số cá nhân"
              description="Chiều cao, cân nặng, BMI và giờ ngủ do người dùng tự nhập."
            />
            <a className="feature st-card-link" href="#health?view=statistics">
              <div className="feature-top">
                <h3>Thống kê hệ thống</h3>
                <span className="status">Quản trị viên</span>
              </div>
              <p>Quản trị viên xem số liệu tổng hợp, không xem hội thoại cá nhân.</p>
            </a>
          </div>
          <p className="module-note">
            Bản khung chưa bật xử lý dữ liệu cá nhân. Các chức năng sẽ được bổ sung trong module
            này.
          </p>
        </>
      )}
    </ModulePanel>
  );
}
