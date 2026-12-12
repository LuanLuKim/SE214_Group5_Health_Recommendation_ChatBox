import type { HealthProfile, HealthProfileInput } from '@health/contracts';
import { getJson, sendJson } from '../../lib/api';

/** UC-04 health profile client (docs/API.md, "M3 – UC-04"). Both routes need a signed-in user with consent. */

export const getProfile = (signal?: AbortSignal) =>
  getJson<HealthProfile>('/api/v1/health/profile', signal);

/** PUT replaces the whole profile and returns it read back from the database, BMI included. */
export const saveProfile = (input: HealthProfileInput, signal?: AbortSignal) =>
  sendJson<HealthProfile>('PUT', '/api/v1/health/profile', input, signal);
