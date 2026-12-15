import type {
  HealthMetricInput,
  HealthMetricPoint,
  HealthMetricsPeriod,
  HealthMetricsView,
} from '@health/contracts';
import { getJson, sendJson } from '../../lib/api';
import { metricIsStored, metricsProblem, type MetricsProblemKind } from './metrics-format';

/** UC-05 client (docs/API.md, "M3 – UC-05"). Reading and saving need a signed-in user with consent. */

/** The week (7 days) or month (30 days) ending today; the server also sends the stats comment. */
export const getMetrics = (period: HealthMetricsPeriod, signal?: AbortSignal) =>
  getJson<HealthMetricsView>(`/api/v1/health/metrics?${new URLSearchParams({ period })}`, signal);

/** One record per day: sending the same date again updates it. A metric left out keeps its value. */
export const saveMetric = (date: string, input: HealthMetricInput, signal?: AbortSignal) =>
  sendJson<HealthMetricPoint>('PUT', `/api/v1/health/metrics/${date}`, input, signal);

export type MetricSaveOutcome =
  | { kind: 'saved' }
  /** The browser timed out and a follow-up read could not tell whether the save happened. */
  | { kind: 'unsure' }
  | { kind: 'failed'; problem: { kind: MetricsProblemKind; message: string } };

/**
 * Saves one day and never reports "saved" unless the server confirmed it. When the browser gives up
 * waiting, the server may still have saved, so it reads the last 30 days back: if that day already
 * holds what was sent, the save counts as done; otherwise the caller says it is not sure. Sending
 * again is safe because one day has one record and the same PUT only updates it.
 */
export async function saveMetricSafely(
  date: string,
  body: HealthMetricInput,
  save: typeof saveMetric = saveMetric,
  read: typeof getMetrics = getMetrics,
): Promise<MetricSaveOutcome> {
  try {
    await save(date, body);
    return { kind: 'saved' };
  } catch (error) {
    const problem = metricsProblem(error);
    if (problem.kind !== 'timeout') return { kind: 'failed', problem };
    try {
      const { data } = await read('month');
      if (metricIsStored(data, date, body)) return { kind: 'saved' };
    } catch {
      // No answer to the read either.
    }
    return { kind: 'unsure' };
  }
}
