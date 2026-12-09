import test from 'node:test';
import assert from 'node:assert/strict';
import {
  registrationConsent,
  validateRegistration,
  type RegistrationConsentValues,
  type RegistrationValues,
} from '../../../apps/web/src/modules/accounts/registration-validation';
import { resolveTermsVersion } from '../../../apps/web/src/modules/accounts/terms-version';

const validValues: RegistrationValues = {
  displayName: 'Nguyễn Văn A',
  email: 'user@example.com',
  password: 'strong-pass-123',
  passwordConfirmation: 'strong-pass-123',
};

const acceptedConsent: RegistrationConsentValues = {
  adultConfirmed: true,
  termsAccepted: true,
  healthDataProcessingAccepted: true,
  nonDiagnosticAcknowledged: true,
};

test('valid registration values and explicit consent pass validation', () => {
  assert.deepEqual(validateRegistration(validValues, acceptedConsent), {});
});

test('registration validation checks UTF-8 password byte limits and confirmation', () => {
  const errors = validateRegistration(
    { ...validValues, password: 'ééé', passwordConfirmation: 'different' },
    acceptedConsent,
  );

  assert.equal(errors.password, 'Mật khẩu phải có từ 8 đến 72 byte UTF-8.');
  assert.equal(errors.passwordConfirmation, 'Mật khẩu xác nhận chưa khớp.');
});

test('registration cannot be submitted without every explicit consent', () => {
  const errors = validateRegistration(validValues, {
    ...acceptedConsent,
    adultConfirmed: false,
  });

  assert.ok(errors.consent);
  assert.throws(() => registrationConsent({ ...acceptedConsent, termsAccepted: false }, 'v1'));
});

test('registration uses the effective v2 terms version from the shared build configuration', () => {
  const termsVersion = resolveTermsVersion('v2');
  assert.deepEqual(registrationConsent(acceptedConsent, termsVersion), {
    termsAccepted: true,
    healthDataProcessingAccepted: true,
    nonDiagnosticAcknowledged: true,
    adultConfirmed: true,
    termsVersion: 'v2',
  });
});
