import type { RegistrationConsent } from '../../lib/api';

export interface RegistrationValues {
  displayName: string;
  email: string;
  password: string;
  passwordConfirmation: string;
}

export interface RegistrationConsentValues {
  adultConfirmed: boolean;
  termsAccepted: boolean;
  healthDataProcessingAccepted: boolean;
  nonDiagnosticAcknowledged: boolean;
}

export type RegistrationField = keyof RegistrationValues;
export type RegistrationErrors = Partial<Record<RegistrationField | 'consent', string>>;

export function validateRegistration(
  values: RegistrationValues,
  consent: RegistrationConsentValues,
): RegistrationErrors {
  const errors: RegistrationErrors = {};
  const email = values.email.trim();
  const passwordBytes = new TextEncoder().encode(values.password).length;

  if (!values.displayName.trim() || values.displayName.trim().length > 100) {
    errors.displayName = 'Nhập họ tên, tối đa 100 ký tự.';
  }
  if (
    email.length > 254 ||
    !/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$/.test(
      email,
    )
  ) {
    errors.email = 'Email chưa đúng định dạng.';
  }
  if (passwordBytes < 8 || passwordBytes > 72) {
    errors.password = 'Mật khẩu phải có từ 8 đến 72 byte UTF-8.';
  }
  if (values.passwordConfirmation !== values.password) {
    errors.passwordConfirmation = 'Mật khẩu xác nhận chưa khớp.';
  }
  if (
    !consent.adultConfirmed ||
    !consent.termsAccepted ||
    !consent.healthDataProcessingAccepted ||
    !consent.nonDiagnosticAcknowledged
  ) {
    errors.consent = 'Vui lòng xác nhận đủ tuổi và chấp thuận các nội dung bắt buộc.';
  }
  return errors;
}

export function registrationConsent(
  values: RegistrationConsentValues,
  termsVersion: string,
): RegistrationConsent {
  if (
    !values.adultConfirmed ||
    !values.termsAccepted ||
    !values.healthDataProcessingAccepted ||
    !values.nonDiagnosticAcknowledged
  ) {
    throw new Error('All registration consent values must be accepted.');
  }
  return {
    termsAccepted: true,
    healthDataProcessingAccepted: true,
    nonDiagnosticAcknowledged: true,
    adultConfirmed: true,
    termsVersion,
  };
}
