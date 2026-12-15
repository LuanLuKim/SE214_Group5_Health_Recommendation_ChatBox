import { useState } from 'react';
import { ModulePanel } from '../../components/ModulePanel';
import { MetricsPanel } from './MetricsPanel';
import { ProfileForm } from './ProfileForm';

export default function Page() {
  // Saving the profile also records today's weight, so the metrics charts reload after it.
  const [metricsKey, setMetricsKey] = useState(0);

  return (
    <ModulePanel id="health">
      <ProfileForm onSaved={() => setMetricsKey((value) => value + 1)} />
      <MetricsPanel refreshKey={metricsKey} />
    </ModulePanel>
  );
}
