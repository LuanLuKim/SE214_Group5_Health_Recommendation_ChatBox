import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiError } from '../../../apps/web/src/lib/api';
import { getProfile, saveProfile } from '../../../apps/web/src/modules/health/health-api';
import {
  EMPTY_DRAFT,
  draftFromProfile,
  formatBmi,
  formatDate,
  formatMeasure,
  hasProfile,
  parseNumber,
  profileErrors,
  profileProblem,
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
