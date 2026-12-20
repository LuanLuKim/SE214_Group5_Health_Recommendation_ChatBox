import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiError } from '../../../apps/web/src/lib/api';
import {
  getProfile,
  loadOwnerId,
  saveProfile,
  saveProfileSafely,
} from '../../../apps/web/src/modules/health/health-api';
import {
  DRAFT_TTL_MS,
  clearUnsavedProfileDraft,
  draftEpoch,
  recallDraft,
  rememberDraft,
  watchSignOut,
} from '../../../apps/web/src/modules/health/profile-draft';
import {
  ACCOUNT_ROUTES,
  EMPTY_DRAFT,
  SAVE_UNSURE_MESSAGE,
  draftFromProfile,
  formatBmi,
  formatDate,
  formatMeasure,
  hasProfile,
  isDirty,
  isTimeout,
  parseNumber,
  profileErrors,
  profileProblem,
  recoveryFor,
  sameProfile,
  saveFailedText,
  sexLabel,
  splitAllergies,
  toInput,
  type ProfileDraft,
} from '../../../apps/web/src/modules/health/profile-form';

type FetchInput = Parameters<typeof fetch>[0];
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const valid: ProfileDraft = {
  heightCm: '170',
  weightKg: '65',
  age: '30',
  sex: 'FEMALE',
  foodAllergies: '',
};

const emptyProfile = {
  heightCm: null,
  weightKg: null,
  weightRecordedOn: null,
  age: null,
  sex: null,
  foodAllergies: [],
  bmi: null,
  bmiNote: null,
};

test('numbers accept a decimal comma or point and nothing else', () => {
  assert.equal(parseNumber('65'), 65);
  assert.equal(parseNumber(' 65,5 '), 65.5);
  assert.equal(parseNumber('65.5'), 65.5);
  assert.equal(parseNumber('-170'), -170);
  for (const bad of ['', '   ', 'abc', '65kg', '1e3', '6 5', 'Infinity', '--1']) {
    assert.equal(parseNumber(bad), null, bad);
  }
});

test('a valid draft has no errors and becomes the PUT body (TC-04-02)', () => {
  assert.deepEqual(profileErrors(valid), {});
  assert.deepEqual(
    toInput({ ...valid, weightKg: '65,5', foodAllergies: ' Đậu phộng ; hải sản,, ' }),
    {
      heightCm: 170,
      weightKg: 65.5,
      age: 30,
      sex: 'FEMALE',
      foodAllergies: ['Đậu phộng', 'hải sản'],
    },
  );
});

test('age 17, a negative height and a text weight are each reported on their own field (TC-04-03)', () => {
  const errors = profileErrors({ ...valid, age: '17', heightCm: '-170', weightKg: 'sáu mươi' });
  assert.deepEqual(Object.keys(errors).sort(), ['age', 'heightCm', 'weightKg']);
  assert.match(errors.age!, /18/);
  assert.match(errors.heightCm!, /50.*250 cm/);
  assert.match(errors.weightKg!, /số/);
  assert.equal(toInput({ ...valid, age: '17' }), null);
});

test('limits are inclusive and match the API', () => {
  assert.deepEqual(profileErrors({ ...valid, heightCm: '50', weightKg: '20', age: '18' }), {});
  assert.deepEqual(profileErrors({ ...valid, heightCm: '250', weightKg: '300', age: '120' }), {});
  assert.ok(profileErrors({ ...valid, heightCm: '49.9' }).heightCm);
  assert.ok(profileErrors({ ...valid, heightCm: '250,1' }).heightCm);
  assert.ok(profileErrors({ ...valid, weightKg: '19' }).weightKg);
  assert.ok(profileErrors({ ...valid, weightKg: '301' }).weightKg);
  assert.ok(profileErrors({ ...valid, age: '121' }).age);
});

test('age must be a whole number and sex must be chosen', () => {
  assert.ok(profileErrors({ ...valid, age: '30,5' }).age);
  assert.ok(profileErrors({ ...valid, age: '' }).age);
  assert.ok(profileErrors({ ...valid, sex: '' }).sex);
  assert.deepEqual(Object.keys(profileErrors(EMPTY_DRAFT)).sort(), [
    'age',
    'heightCm',
    'sex',
    'weightKg',
  ]);
});

test('error messages never repeat what the user typed', () => {
  const errors = profileErrors({ ...valid, heightCm: '98765', age: '4242' });
  assert.doesNotMatch(errors.heightCm!, /98765/);
  assert.doesNotMatch(errors.age!, /4242/);
});

test('allergies are trimmed, de-duplicated without case and limited like the server', () => {
  assert.deepEqual(splitAllergies('Tôm, tôm; TÔM\nSữa'), ['Tôm', 'Sữa']);
  assert.deepEqual(profileErrors({ ...valid, foodAllergies: 'a, A, b' }), {});
  const twentyOne = Array.from({ length: 21 }, (_, index) => `mục ${index}`).join(', ');
  assert.match(profileErrors({ ...valid, foodAllergies: twentyOne }).foodAllergies!, /20/);
  assert.deepEqual(
    profileErrors({
      ...valid,
      foodAllergies: Array.from({ length: 20 }, (_, i) => `m${i}`).join(','),
    }),
    {},
  );
  assert.match(profileErrors({ ...valid, foodAllergies: 'x'.repeat(51) }).foodAllergies!, /50/);
  assert.deepEqual(profileErrors({ ...valid, foodAllergies: 'x'.repeat(50) }), {});
});

test('BMI shows one decimal with a decimal comma, and a dash when missing (TC-04-02)', () => {
  assert.equal(formatBmi(22.49), '22,5');
  assert.equal(formatBmi(18), '18');
  assert.equal(formatBmi(null), '—');
  assert.equal(formatMeasure(170, 'cm'), '170 cm');
  assert.equal(formatMeasure(65.5, 'kg'), '65,5 kg');
  assert.equal(formatMeasure(null, 'kg'), '—');
});

test('dates use dd/mm/yyyy and sex has a Vietnamese label', () => {
  assert.equal(formatDate('2026-12-11'), '11/12/2026');
  assert.equal(formatDate('hôm nay'), 'hôm nay');
  assert.equal(sexLabel('FEMALE'), 'Nữ');
  assert.equal(sexLabel('UNSPECIFIED'), 'Không muốn nêu');
  assert.equal(sexLabel(null), '—');
});

test('a new account has no profile and an empty form (TC-04-01)', () => {
  assert.equal(hasProfile(emptyProfile), false);
  assert.deepEqual(draftFromProfile(emptyProfile), EMPTY_DRAFT);
  assert.equal(hasProfile({ ...emptyProfile, foodAllergies: ['tôm'] }), true);
});

test('cancelling restores the saved values into the draft (TC-04-04)', () => {
  const saved = {
    ...emptyProfile,
    heightCm: 170,
    weightKg: 65.5,
    age: 30,
    sex: 'MALE' as const,
    foodAllergies: ['tôm', 'sữa'],
    bmi: 22.66,
  };
  assert.deepEqual(draftFromProfile(saved), {
    heightCm: '170',
    weightKg: '65,5',
    age: '30',
    sex: 'MALE',
    foodAllergies: 'tôm, sữa',
  });
  // The text the form shows must read back as the same numbers.
  assert.deepEqual(toInput(draftFromProfile(saved)), {
    heightCm: 170,
    weightKg: 65.5,
    age: 30,
    sex: 'MALE',
    foodAllergies: ['tôm', 'sữa'],
  });
});

test('failed requests map to a next step', () => {
  assert.equal(profileProblem(new ApiError(401, undefined, 'x', undefined)).kind, 'login');
  const consent = profileProblem(new ApiError(403, 'HEALTH_CONSENT_REQUIRED', 'Cần đồng ý', 'r1'));
  assert.deepEqual(consent, { kind: 'consent', message: 'Cần đồng ý' });
  const invalid = profileProblem(
    new ApiError(400, 'HEALTH_PROFILE_INVALID', 'Chiều cao không hợp lệ', 'r2'),
  );
  assert.deepEqual(invalid, { kind: 'invalid', message: 'Chiều cao không hợp lệ' });
  assert.deepEqual(
    profileProblem(new ApiError(500, 'HEALTH_PROFILE_SAVE_FAILED', 'Thử lại', 'r3')),
    {
      kind: 'error',
      message: 'Thử lại',
    },
  );
  assert.match(profileProblem(new TypeError('Failed to fetch')).message, /máy chủ/);
});

test('saving sends a CSRF-protected PUT with the profile and returns what the server read back', async (t) => {
  const calls: { url: string; init: RequestInit | undefined }[] = [];
  const saved = {
    ...emptyProfile,
    heightCm: 170,
    weightKg: 65,
    age: 30,
    sex: 'FEMALE',
    bmi: 22.49,
  };
  t.mock.method(globalThis, 'fetch', async (input: FetchInput, init?: RequestInit) => {
    if (String(input) === '/api/v1/csrf') return json(200, { data: { token: 'tok-1' } });
    calls.push({ url: String(input), init });
    return json(200, { data: saved });
  });
  const input = toInput(valid)!;
  const { data } = await saveProfile(input);
  assert.deepEqual(data, saved);
  assert.equal(calls.length, 1);
  assert.equal(calls[0]!.url, '/api/v1/health/profile');
  assert.equal(calls[0]!.init?.method, 'PUT');
  assert.equal((calls[0]!.init?.headers as Record<string, string>)['X-XSRF-TOKEN'], 'tok-1');
  assert.deepEqual(JSON.parse(String(calls[0]!.init?.body)), { ...input, foodAllergies: [] });
});

test('a rejected save throws, so the screen never reports "saved" (NFR-04)', async (t) => {
  t.mock.method(globalThis, 'fetch', async (input: FetchInput) => {
    if (String(input) === '/api/v1/csrf') return json(200, { data: { token: 'tok-1' } });
    return json(400, {
      error: { code: 'HEALTH_PROFILE_INVALID', message: 'Tuổi không hợp lệ', requestId: 'r9' },
    });
  });
  await assert.rejects(saveProfile(toInput(valid)!), (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.status, 400);
    assert.equal(error.code, 'HEALTH_PROFILE_INVALID');
    return true;
  });
});

test('loading reads the profile of the signed-in user', async (t) => {
  const urls: string[] = [];
  t.mock.method(globalThis, 'fetch', async (input: FetchInput) => {
    urls.push(String(input));
    return json(200, { data: emptyProfile });
  });
  const { data } = await getProfile();
  assert.deepEqual(urls, ['/api/v1/health/profile']);
  assert.equal(data.bmi, null);
});

// ---- Slow PUT, 401/403 and unsaved values (review of #114) ----

const timeoutError = () => new DOMException('The operation timed out.', 'TimeoutError');
const input = toInput(valid)!;
const stored = {
  ...emptyProfile,
  heightCm: 170,
  weightKg: 65,
  age: 30,
  sex: 'FEMALE' as const,
  bmi: 22.49,
};

test('a browser timeout is told apart from a network failure', () => {
  assert.equal(isTimeout(timeoutError()), true);
  assert.equal(isTimeout(new DOMException('aborted', 'AbortError')), true);
  assert.equal(isTimeout(new TypeError('Failed to fetch')), false);
  assert.equal(isTimeout(new ApiError(500, 'X', 'y', 'r')), false);
  assert.equal(profileProblem(timeoutError()).kind, 'timeout');
  assert.equal(profileProblem(new TypeError('Failed to fetch')).kind, 'error');
});

test('every 401/403 the API can send maps to its own next step', () => {
  const cases: [ApiError, string][] = [
    [new ApiError(401, 'SESSION_INVALID', 'Phiên hết hạn', 'r'), 'login'],
    [new ApiError(401, undefined, 'x', undefined), 'login'],
    [new ApiError(403, 'CSRF_INVALID', 'Yêu cầu bảo mật hết hạn', 'r'), 'login'],
    [new ApiError(403, 'HEALTH_CONSENT_REQUIRED', 'Cần đồng ý', 'r'), 'consent'],
    [new ApiError(403, 'ACCESS_DENIED', 'Không có quyền', 'r'), 'denied'],
  ];
  for (const [error, kind] of cases)
    assert.equal(profileProblem(error).kind, kind, String(error.code));
  assert.deepEqual(profileProblem(new ApiError(403, 'ACCESS_DENIED', 'Không có quyền', 'r')), {
    kind: 'denied',
    message: 'Không có quyền',
  });
});

test('after 401/403 the notice says the typed values are kept; other errors do not claim it', () => {
  const login = saveFailedText(profileProblem(new ApiError(401, undefined, 'x', undefined)));
  assert.match(login, /^Chưa lưu được\./);
  assert.match(login, /nhập vẫn được giữ/);
  assert.match(saveFailedText({ kind: 'consent', message: 'Cần đồng ý' }), /nhập vẫn được giữ/);
  assert.doesNotMatch(saveFailedText({ kind: 'error', message: 'Lỗi' }), /giữ/);
  assert.doesNotMatch(saveFailedText({ kind: 'denied', message: 'Không có quyền' }), /giữ/);
});

test('a slow save that the browser gave up on is confirmed by reading the profile back', async () => {
  let reads = 0;
  const outcome = await saveProfileSafely(
    input,
    async () => {
      throw timeoutError();
    },
    async () => {
      reads += 1;
      return { data: stored };
    },
  );
  assert.deepEqual(outcome, { kind: 'saved', profile: stored });
  assert.equal(reads, 1);
});

test('a timed-out save the server never applied is reported as not sure, not as saved', async () => {
  const outcome = await saveProfileSafely(
    input,
    async () => {
      throw timeoutError();
    },
    async () => ({ data: { ...stored, heightCm: 160 } }),
  );
  assert.deepEqual(outcome, { kind: 'unsure' });
  assert.match(SAVE_UNSURE_MESSAGE, /chưa biết hồ sơ đã được lưu hay chưa/);
});

test('if the read after a timeout also fails the outcome is still not sure', async () => {
  const outcome = await saveProfileSafely(
    input,
    async () => {
      throw timeoutError();
    },
    async () => {
      throw timeoutError();
    },
  );
  assert.deepEqual(outcome, { kind: 'unsure' });
});

test('401, 403 and server errors fail without reading the profile back', async () => {
  for (const error of [
    new ApiError(401, 'SESSION_INVALID', 'Hết phiên', 'r'),
    new ApiError(403, 'CSRF_INVALID', 'Token hết hạn', 'r'),
    new ApiError(403, 'HEALTH_CONSENT_REQUIRED', 'Cần đồng ý', 'r'),
    new ApiError(400, 'HEALTH_PROFILE_INVALID', 'Sai giá trị', 'r'),
  ]) {
    let reads = 0;
    const outcome = await saveProfileSafely(
      input,
      async () => {
        throw error;
      },
      async () => {
        reads += 1;
        return { data: stored };
      },
    );
    assert.equal(outcome.kind, 'failed', String(error.code));
    assert.equal(reads, 0, String(error.code));
  }
});

test('a confirmed save returns the stored profile', async () => {
  const outcome = await saveProfileSafely(
    input,
    async () => ({ data: stored }),
    async () => {
      throw new Error('must not read');
    },
  );
  assert.deepEqual(outcome, { kind: 'saved', profile: stored });
});

test('the real client turns a hung PUT, a 401 and a 403 into the same outcomes', async (t) => {
  let mode: 'timeout' | '401' | '403' = 'timeout';
  t.mock.method(globalThis, 'fetch', async (url: FetchInput) => {
    if (String(url) === '/api/v1/csrf') return json(200, { data: { token: 't' } });
    if (mode === 'timeout') throw timeoutError();
    if (mode === '401')
      return json(401, {
        error: { code: 'SESSION_INVALID', message: 'Hết phiên', requestId: 'r' },
      });
    return json(403, { error: { code: 'CSRF_INVALID', message: 'Token hết hạn', requestId: 'r' } });
  });
  const failing = async () => {
    throw new TypeError('read failed');
  };
  assert.deepEqual(await saveProfileSafely(input, saveProfile, failing), { kind: 'unsure' });
  mode = '401';
  assert.equal(
    ((await saveProfileSafely(input, saveProfile, failing)) as { problem: { kind: string } })
      .problem.kind,
    'login',
  );
  mode = '403';
  assert.equal(
    ((await saveProfileSafely(input, saveProfile, failing)) as { problem: { kind: string } })
      .problem.kind,
    'login',
  );
});

test('the server profile equals what was sent regardless of allergy order or case', () => {
  const sent = { ...input, foodAllergies: ['Tôm', 'sữa'] };
  assert.equal(sameProfile({ ...stored, foodAllergies: ['SỮA', 'tôm'] }, sent), true);
  assert.equal(sameProfile({ ...stored, foodAllergies: ['sữa'] }, sent), false);
  assert.equal(sameProfile({ ...stored, weightKg: 66 }, input), false);
  assert.equal(sameProfile({ ...stored, sex: 'MALE' }, input), false);
  assert.equal(sameProfile(emptyProfile, input), false);
});

test('the form is "dirty" only when it differs from the saved profile', () => {
  assert.equal(isDirty(draftFromProfile(stored), stored), false);
  assert.equal(isDirty({ ...draftFromProfile(stored), age: '31' }, stored), true);
  assert.equal(isDirty(EMPTY_DRAFT, emptyProfile), false);
  assert.equal(isDirty({ ...EMPTY_DRAFT, heightCm: '1' }, emptyProfile), true);
});

const ALICE = '11111111-1111-4111-8111-111111111111';
const BOB = '22222222-2222-4222-8222-222222222222';

test('unsaved values come back to the same account that typed them (sign in again)', () => {
  clearUnsavedProfileDraft();
  const typed = { ...draftFromProfile(stored), weightKg: '70' };
  assert.equal(recallDraft(stored, ALICE), null);
  rememberDraft(typed, stored, ALICE, { now: 1_000 });
  assert.deepEqual(recallDraft(stored, ALICE, 2_000), typed);
  // Still there for another remount until saved or cancelled.
  assert.deepEqual(recallDraft(stored, ALICE, 3_000), typed);
});

test('a different account never receives the draft, even when both saved profiles are empty', () => {
  clearUnsavedProfileDraft();
  // Two new accounts: identical (empty) profiles, so comparing profile values could not tell them apart.
  const typed = { ...EMPTY_DRAFT, heightCm: '170', weightKg: '65' };
  rememberDraft(typed, emptyProfile, ALICE, { now: 1_000 });
  assert.equal(recallDraft(emptyProfile, BOB, 2_000), null);
  // And Alice does not get it back afterwards: it was dropped when someone else looked for it.
  assert.equal(recallDraft(emptyProfile, ALICE, 3_000), null);
});

test('when the signed-in account is unknown nothing is kept and nothing is returned', () => {
  clearUnsavedProfileDraft();
  const typed = { ...draftFromProfile(stored), weightKg: '70' };
  rememberDraft(typed, stored, ALICE, { now: 1_000 });
  assert.equal(recallDraft(stored, null, 2_000), null, 'unknown owner gets nothing');
  assert.equal(recallDraft(stored, ALICE, 3_000), null, 'and the draft was dropped');
  rememberDraft(typed, stored, null);
  rememberDraft(typed, stored, undefined);
  rememberDraft(typed, stored, '');
  assert.equal(recallDraft(stored, ALICE, 4_000), null);
  assert.equal(recallDraft(stored, '', 4_000), null);
});

test('unsaved values belong to the profile they started from', () => {
  clearUnsavedProfileDraft();
  const typed = { ...draftFromProfile(stored), weightKg: '70' };
  rememberDraft(typed, stored, ALICE, { now: 1_000 });
  assert.equal(recallDraft({ ...stored, heightCm: 180 }, ALICE, 2_000), null);
  assert.equal(recallDraft(stored, ALICE, 3_000), null, 'dropped after a mismatch');
});

test('unsaved values expire, and saving or cancelling clears them', () => {
  const typed = { ...draftFromProfile(stored), weightKg: '70' };
  rememberDraft(typed, stored, ALICE, { now: 0 });
  assert.deepEqual(recallDraft(stored, ALICE, DRAFT_TTL_MS), typed);
  rememberDraft(typed, stored, ALICE, { now: 0 });
  assert.equal(recallDraft(stored, ALICE, DRAFT_TTL_MS + 1), null);
  rememberDraft(typed, stored, ALICE, { now: 0 });
  clearUnsavedProfileDraft();
  assert.equal(recallDraft(stored, ALICE, 1), null);
});

test('a form that is still open when sign-out clears the draft cannot write it back', () => {
  clearUnsavedProfileDraft();
  const typed = { ...draftFromProfile(stored), weightKg: '70' };
  // The form opened under this epoch and keeps it in a ref.
  const openedUnder = draftEpoch();
  // Sign-out (#228) clears while the form is still mounted ...
  clearUnsavedProfileDraft();
  // ... then the form unmounts and its cleanup tries to remember what was typed.
  rememberDraft(typed, stored, ALICE, { epoch: openedUnder, now: 1_000 });
  assert.equal(recallDraft(stored, ALICE, 2_000), null);
  // A form opened after the clear is allowed to remember.
  rememberDraft(typed, stored, ALICE, { epoch: draftEpoch(), now: 3_000 });
  assert.deepEqual(recallDraft(stored, ALICE, 4_000), typed);
  clearUnsavedProfileDraft();
});

test('the account id is session.id from GET /accounts/me/session, and any failure means "unknown"', async (t) => {
  const urls: string[] = [];
  let mode: 'ok' | 'no-id' | '401' | 'offline' = 'ok';
  t.mock.method(globalThis, 'fetch', async (url: FetchInput) => {
    urls.push(String(url));
    if (mode === 'offline') throw new TypeError('Failed to fetch');
    if (mode === '401')
      return json(401, {
        error: { code: 'SESSION_INVALID', message: 'Hết phiên', requestId: 'r' },
      });
    return json(200, {
      data: mode === 'ok' ? { id: ALICE, displayName: 'A' } : { displayName: 'A' },
    });
  });
  assert.equal(await loadOwnerId(), ALICE);
  assert.deepEqual(urls, ['/api/v1/accounts/me/session']);
  mode = 'no-id';
  assert.equal(await loadOwnerId(), null);
  mode = '401';
  assert.equal(await loadOwnerId(), null);
  mode = 'offline';
  assert.equal(await loadOwnerId(), null);
});

test('unsaved values are kept in memory only, never in browser storage', () => {
  const touched: string[] = [];
  const trap = { getItem: () => (touched.push('get'), null), setItem: () => touched.push('set') };
  Object.assign(globalThis, { localStorage: trap, sessionStorage: trap });
  rememberDraft(draftFromProfile(stored), stored, ALICE);
  recallDraft(stored, ALICE);
  clearUnsavedProfileDraft();
  delete (globalThis as Record<string, unknown>).localStorage;
  delete (globalThis as Record<string, unknown>).sessionStorage;
  assert.deepEqual(touched, []);
});

test('401 and a missing consent go to different places, as built in #228', () => {
  assert.deepEqual(ACCOUNT_ROUTES, { login: '#login', consent: '#home' });
  const login = recoveryFor('login');
  const consent = recoveryFor('consent');
  assert.equal(login.href, '#login');
  assert.equal(login.linkLabel, 'Đăng nhập lại');
  assert.equal(consent.href, '#home');
  assert.equal(consent.linkLabel, 'Xác nhận đồng ý');
  assert.match(login.guidance, /Đăng nhập lại rồi mở lại trang này/);
  assert.match(consent.guidance, /Xác nhận đồng ý xử lý dữ liệu sức khỏe rồi mở lại trang này/);
  assert.notEqual(login.guidance, consent.guidance);
  // Both screens exist now: no "not in this version yet" wording is left.
  for (const text of [login.guidance, consent.guidance]) assert.doesNotMatch(text, /chưa có/);
});

test('signing out clears the draft; a session that only expires keeps it for the same account', () => {
  clearUnsavedProfileDraft();
  const typed = { ...draftFromProfile(stored), weightKg: '70' };
  const events = new EventTarget();
  const stop = watchSignOut(events);

  rememberDraft(typed, stored, ALICE, { now: 1_000 });
  events.dispatchEvent(new Event('health-account-session-expired'));
  assert.deepEqual(recallDraft(stored, ALICE, 2_000), typed, 'expiry keeps it');

  const before = draftEpoch();
  events.dispatchEvent(new Event('health-account-logout'));
  assert.equal(recallDraft(stored, ALICE, 3_000), null, 'sign-out clears it');
  assert.equal(draftEpoch(), before + 1, 'and stops a still-open form from writing it back');

  stop();
  rememberDraft(typed, stored, ALICE, { now: 4_000 });
  events.dispatchEvent(new Event('health-account-logout'));
  assert.deepEqual(recallDraft(stored, ALICE, 5_000), typed, 'no longer listening after stop()');
  clearUnsavedProfileDraft();
});
