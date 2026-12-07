import { useEffect, useState } from 'react';
import { ModulePanel } from '../../components/ModulePanel';
import { PlanChooser } from './PlanChooser';
import { Reminders } from './Reminders';
import { TodayView } from './TodayView';

const TABS = [
  { id: 'today', label: 'Hôm nay' },
  { id: 'plans', label: 'Chọn lộ trình' },
  { id: 'reminders', label: 'Nhắc nhở' },
] as const;
type Tab = (typeof TABS)[number]['id'];

/** Reads the tab from `#lifestyle?tab=…` so each screen has its own link. */
function tabFromHash(): Tab {
  if (typeof window === 'undefined') return 'today';
  const query = window.location.hash.split('?')[1] ?? '';
  const value = new URLSearchParams(query).get('tab');
  return TABS.find((tab) => tab.id === value)?.id ?? 'today';
}

/** M6: UC-13 today's habits, UC-12 choose a plan, UC-14 reminders. */
export default function Page() {
  const [tab, setTab] = useState<Tab>(tabFromHash);

  useEffect(() => {
    const onHashChange = () => setTab(tabFromHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const open = (next: Tab) => {
    window.location.hash = `lifestyle?tab=${next}`;
    setTab(next);
  };

  return (
    <ModulePanel id="lifestyle">
      <div className="ls-tabs" role="tablist" aria-label="Lộ trình sinh hoạt">
        {TABS.map((item) => (
          <button
            key={item.id}
            id={`ls-tab-${item.id}`}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            aria-controls="ls-panel"
            onClick={() => open(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div id="ls-panel" role="tabpanel" aria-labelledby={`ls-tab-${tab}`} className="ls-panel">
        {tab === 'today' && <TodayView onChoosePlan={() => open('plans')} />}
        {tab === 'plans' && <PlanChooser />}
        {tab === 'reminders' && <Reminders />}
      </div>
    </ModulePanel>
  );
}
