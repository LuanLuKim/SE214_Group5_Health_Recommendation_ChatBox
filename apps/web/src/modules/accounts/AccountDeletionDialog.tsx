import { useEffect, useRef, type FormEvent, type KeyboardEvent } from 'react';

const trashIcon = new URL('../../assets/accounts/icon-trash.svg', import.meta.url).href;
const closeIcon = new URL('../../assets/accounts/icon-close.svg', import.meta.url).href;
const alertIcon = new URL('../../assets/accounts/icon-alert.svg', import.meta.url).href;

export function AccountDeletionDialog({
  email,
  digits,
  busy,
  error,
  secondsLeft,
  resendSecondsLeft,
  onClose,
  onDigitsChange,
  onResend,
  onConfirm,
}: {
  email: string;
  digits: string[];
  busy: boolean;
  error: string;
  secondsLeft: number;
  resendSecondsLeft: number;
  onClose: () => void;
  onDigitsChange: (digits: string[]) => void;
  onResend: () => void;
  onConfirm: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const inputs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    inputs.current[0]?.focus();
  }, []);

  function updateDigits(index: number, value: string) {
    const entered = value.replace(/\D/g, '');
    const next = [...digits];
    entered
      .slice(0, next.length - index)
      .split('')
      .forEach((digit, offset) => {
        next[index + offset] = digit;
      });
    if (entered.length === 0) next[index] = '';
    onDigitsChange(next);
    if (entered.length > 0) {
      inputs.current[Math.min(index + entered.length, next.length - 1)]?.focus();
    }
  }

  function handleKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Backspace' && !digits[index] && index > 0) {
      inputs.current[index - 1]?.focus();
    }
  }

  return (
    <div
      className="account-dialog-overlay"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose();
      }}
    >
      <section
        className="account-deletion-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-deletion-dialog-title"
      >
        <div className="account-dialog-heading">
          <span className="account-dialog-icon" aria-hidden="true">
            <img src={trashIcon} alt="" />
          </span>
          <button
            type="button"
            className="account-dialog-close"
            aria-label="Đóng xác nhận xóa tài khoản"
            onClick={onClose}
          >
            <img src={closeIcon} alt="" />
          </button>
        </div>
        <h2 id="account-deletion-dialog-title">Xác nhận xóa tài khoản</h2>
        <div className="account-dialog-warning">
          <div className="account-dialog-warning-title">
            <img src={alertIcon} alt="" />
            <strong>Thao tác này không thể khôi phục.</strong>
          </div>
          <p>Toàn bộ dữ liệu sức khỏe sẽ bị xóa vĩnh viễn.</p>
        </div>
        <form className="account-dialog-form" onSubmit={onConfirm}>
          <div className="account-dialog-email">
            <span>Nhập mã OTP đã gửi qua email</span>
            <strong>{email}</strong>
          </div>
          <div className="account-otp-fields" aria-label="Mã OTP 6 chữ số">
            {digits.map((digit, index) => (
              <input
                key={index}
                ref={(element) => {
                  inputs.current[index] = element;
                }}
                aria-label={`Chữ số ${index + 1} của mã OTP`}
                autoComplete={index === 0 ? 'one-time-code' : 'off'}
                inputMode="numeric"
                maxLength={6}
                required
                value={digit}
                disabled={busy}
                onChange={(event) => updateDigits(index, event.currentTarget.value)}
                onKeyDown={(event) => handleKeyDown(index, event)}
              />
            ))}
          </div>
          {error && (
            <p className="account-alert account-dialog-error" role="alert">
              {error}
            </p>
          )}
          <button
            className="account-resend-code"
            type="button"
            disabled={busy || resendSecondsLeft > 0}
            onClick={onResend}
          >
            {resendSecondsLeft > 0 ? `Gửi lại mã (${resendSecondsLeft}s)` : 'Gửi lại mã'}
          </button>
          <div className="account-dialog-actions">
            <button type="button" className="account-secondary-button" onClick={onClose}>
              Hủy bỏ
            </button>
            <button
              type="submit"
              className="account-danger-button"
              disabled={busy || secondsLeft === 0 || digits.join('').length !== 6}
            >
              {busy ? 'Đang xác nhận…' : 'Xóa tài khoản vĩnh viễn'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
