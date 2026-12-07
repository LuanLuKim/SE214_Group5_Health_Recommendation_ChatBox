import { getJson } from '../../lib/api';

/** UC-19 system statistics (docs/API.md, "M3 – UC-19"). Aggregate counts only, never personal data. */

export type MetricKey = 'newAccounts' | 'visits' | 'chatInteractions';

export interface StatisticsDay {
  date: string;
  newAccounts: number;
  visits: number;
  chatInteractions: number;
}

export interface SystemStatistics {
  from: string;
  to: string;
  timezone: string;
  hasData: boolean;
  totals: Record<MetricKey, number>;
  series: StatisticsDay[];
  metrics: { key: MetricKey; label: string; unit: string }[];
  message: string | null;
}

/** Without dates the server returns its default window (HEALTH_STATS_DEFAULT_DAYS). */
export function getStatistics(range: { from?: string; to?: string }, signal?: AbortSignal) {
  const search = new URLSearchParams();
  if (range.from) search.set('from', range.from);
  if (range.to) search.set('to', range.to);
  const query = search.toString();
  return getJson<SystemStatistics>(`/api/v1/health/statistics${query ? `?${query}` : ''}`, signal);
}
