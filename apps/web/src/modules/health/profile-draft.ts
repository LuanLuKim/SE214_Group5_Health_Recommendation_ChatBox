import type { HealthProfile } from '@health/contracts';
import { draftFromProfile, type ProfileDraft } from './profile-form';

/**
 * Keeps what the user typed but has not saved, so a session that expires mid-edit (or a tap on
 * another menu entry) does not lose it. It lives in memory only: health data is never written to
 * localStorage or sessionStorage, so closing or reloading the page drops it. It is handed back only
 * if the saved profile is still the one the user started from (the "base") and within the time limit,
 * which also stops it reaching a different person who signs in on the same tab.
 */

export const DRAFT_TTL_MS = 15 * 60 * 1000;

interface Stored {
  draft: ProfileDraft;
  base: string;
  at: number;
}

let stored: Stored | null = null;

const baseOf = (profile: HealthProfile) => JSON.stringify(draftFromProfile(profile));

export function rememberDraft(draft: ProfileDraft, profile: HealthProfile, now = Date.now()) {
  stored = { draft, base: baseOf(profile), at: now };
}

/** The remembered draft if it still applies to `profile`, otherwise nothing (and it is dropped). */
export function recallDraft(profile: HealthProfile, now = Date.now()): ProfileDraft | null {
  if (!stored) return null;
  if (now - stored.at > DRAFT_TTL_MS || stored.base !== baseOf(profile)) {
    stored = null;
    return null;
  }
  return stored.draft;
}

/** Call after a save or a cancel, and when someone signs out (#228). */
export function clearUnsavedProfileDraft() {
  stored = null;
}
