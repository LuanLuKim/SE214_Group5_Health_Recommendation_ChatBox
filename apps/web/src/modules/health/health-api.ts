import type { HealthProfile, HealthProfileInput } from '@health/contracts';
import { getAccountSession, getJson, sendJson } from '../../lib/api';
import { profileProblem, sameProfile, type ProfileProblemKind } from './profile-form';

/** UC-04 health profile client (docs/API.md, "M3 – UC-04"). Both routes need a signed-in user with consent. */

export const getProfile = (signal?: AbortSignal) =>
  getJson<HealthProfile>('/api/v1/health/profile', signal);

/** PUT replaces the whole profile and returns it read back from the database, BMI included. */
export const saveProfile = (input: HealthProfileInput, signal?: AbortSignal) =>
  sendJson<HealthProfile>('PUT', '/api/v1/health/profile', input, signal);

/**
 * The signed-in account's id, read from the same `GET /accounts/me/session` the app uses to guard
 * customer pages (`session.id`). It ties an unsaved draft to its owner. Null when it cannot be
 * determined, and then no draft is kept or returned.
 */
export const loadOwnerId = (
  signal?: AbortSignal,
  read: typeof getAccountSession = getAccountSession,
): Promise<string | null> =>
  read(signal).then(
    ({ data }) => (typeof data?.id === 'string' && data.id !== '' ? data.id : null),
    () => null,
  );

export type SaveOutcome =
  | { kind: 'saved'; profile: HealthProfile }
  /** The browser timed out and a follow-up read could not tell whether the save happened. */
  | { kind: 'unsure' }
  | { kind: 'failed'; problem: { kind: ProfileProblemKind; message: string } };

/**
 * Saves the profile and never reports "saved" unless the server confirmed it. When the browser gives
 * up waiting, the server may still have saved, so it asks the server what it holds: if that equals
 * what was sent, the save counts as done; otherwise the caller says it is not sure. Sending again is
 * safe because PUT replaces the profile and does not add to it.
 */
export async function saveProfileSafely(
  input: HealthProfileInput,
  save: typeof saveProfile = saveProfile,
  read: typeof getProfile = getProfile,
): Promise<SaveOutcome> {
  try {
    const { data } = await save(input);
    return { kind: 'saved', profile: data ?? (await read()).data };
  } catch (error) {
    const problem = profileProblem(error);
    if (problem.kind !== 'timeout') return { kind: 'failed', problem };
    try {
      const { data } = await read();
      if (sameProfile(data, input)) return { kind: 'saved', profile: data };
    } catch {
      // No answer to the read either.
    }
    return { kind: 'unsure' };
  }
}
