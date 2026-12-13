import { useEffect, useState } from 'react';
import { ModulePanel } from '../../components/ModulePanel';
import { MetricsPanel } from './MetricsPanel';
import { ProfileForm } from './ProfileForm';
import { SystemStatistics } from './SystemStatistics';

/** `#health?view=statistics` opens UC-19 (admin); the role-based menu can link straight to it. */
function viewFromHash(): 'overview' | 'statistics' {
  if (typeof window === 'undefined') return 'overview';
  const query = window.location.hash.split('?')[1] ?? '';
  return new URLSearchParams(query).get('view') === 'statistics' ? 'statistics' : 'overview';
}

export default function Page() {
  const [view, setView] = useState(viewFromHash);
  // Saving the profile also records today's weight, so the metrics charts reload after it.
  const [metricsKey, setMetricsKey] = useState(0);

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
          <ProfileForm onSaved={() => setMetricsKey((value) => value + 1)} />
          <MetricsPanel refreshKey={metricsKey} />
          <div className="feature-grid hp-more">
            <a className="feature st-card-link" href="#health?view=statistics">
              <div className="feature-top">
                <h3>Thống kê hệ thống</h3>
                <span className="status">Quản trị viên</span>
              </div>
              <p>Quản trị viên xem số liệu tổng hợp, không xem hội thoại cá nhân.</p>
            </a>
          </div>
        </>
      )}
    </ModulePanel>
  );
}
