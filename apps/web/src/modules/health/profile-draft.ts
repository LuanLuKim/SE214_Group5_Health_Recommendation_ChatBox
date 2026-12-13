import type { HealthProfile } from '@health/contracts';
import { draftFromProfile, type ProfileDraft } from './profile-form';

/**
 * Keeps what the user typed but has not saved, so a session that expires mid-edit (or a tap on
 * another menu entry) does not lose it. It lives in memory only: health data is never written to
 * localStorage or sessionStorage, so closing or reloading the page drops it.
 *
 * A draft belongs to the account that typed it. It is handed back only to the same account (by id),
 * and only if its saved profile is still the one the draft started from and it is within the time
 * limit. Comparing profile values alone is not enough: two new accounts both have an empty profile.
 * When the signed-in account cannot be identified, nothing is kept and nothing is returned.
 *
 * Signing out clears the draft (the app announces it with `health-account-logout`). A session that
 * only expires keeps it, so the same account can sign in again and carry on.
 */

export const DRAFT_TTL_MS = 15 * 60 * 1000;

interface Stored {
  draft: ProfileDraft;
  base: string;
  /** Id of the account that typed the draft. */
  owner: string;
  at: number;
}

let stored: Stored | null = null;
/** Counts clears (sign-out, save, cancel) so a form that outlived one cannot write a stale draft back. */
let epoch = 0;

const baseOf = (profile: HealthProfile) => JSON.stringify(draftFromProfile(profile));

export const draftEpoch = () => epoch;

/**
 * Remembers `draft` for `owner`. Ignored when the owner is unknown, or when `options.epoch` is
 * given and a clear has happened since (for example sign-out ran while the form was still open).
 */
export function rememberDraft(
  draft: ProfileDraft,
  profile: HealthProfile,
  owner: string | null | undefined,
  options: { epoch?: number; now?: number } = {},
) {
  if (!owner) {
    stored = null;
    return;
  }
  if (options.epoch !== undefined && options.epoch !== epoch) return;
  stored = { draft, base: baseOf(profile), owner, at: options.now ?? Date.now() };
}

/**
 * The remembered draft if it belongs to `owner` and still applies to `profile`. In every other case
 * (another account, no account, expired, saved profile changed) it returns nothing and drops the draft.
 */
export function recallDraft(
  profile: HealthProfile,
  owner: string | null | undefined,
  now = Date.now(),
): ProfileDraft | null {
  if (!stored) return null;
  const applies =
    Boolean(owner) &&
    stored.owner === owner &&
    now - stored.at <= DRAFT_TTL_MS &&
    stored.base === baseOf(profile);
  if (!applies) {
    stored = null;
    return null;
  }
  return stored.draft;
}

/** Call after a save or a cancel, and when someone signs out (#228). */
export function clearUnsavedProfileDraft() {
  stored = null;
  epoch += 1;
}

/** Raised by the account menu after a successful sign-out (components/CustomerAccountMenu.tsx). */
export const SIGN_OUT_EVENT = 'health-account-logout';

/** Clears the draft whenever `target` announces a sign-out. Returns a function that stops listening. */
export function watchSignOut(target: EventTarget): () => void {
  const clear = () => clearUnsavedProfileDraft();
  target.addEventListener(SIGN_OUT_EVENT, clear);
  return () => target.removeEventListener(SIGN_OUT_EVENT, clear);
}

// Listen for the life of the page, so a sign-out clears the draft even while this form is not open.
if (typeof window !== 'undefined') watchSignOut(window);
