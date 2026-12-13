import { useEffect, useState, type FormEvent } from 'react';
import {
  ApiError,
  changeAccountPassword,
  confirmAccountDeletion,
  getAccountProfile,
  requestAccountDeletion,
  type AccountProfile,
} from '../../lib/api';
import { accountErrorMessage, formatAccountDateTime } from './account-display';
import { AccountProfileSummary } from './AccountProfileSummary';

const genericProfileError = 'Không thể tải thông tin tài khoản. Vui lòng thử lại.';

export default function Page() {
  const [profile, setProfile] = useState<AccountProfile | null>(null);
  const [profileError, setProfileError] = useState('');
  const [profileLoading, setProfileLoading] = useState(true);
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [passwordNotice, setPasswordNotice] = useState('');
  const [deletionRequestedAt, setDeletionRequestedAt] = useState<number | null>(null);
  const [deletionCode, setDeletionCode] = useState('');
  const [deletionBusy, setDeletionBusy] = useState(false);
  const [deletionError, setDeletionError] = useState('');
  const [deletionNotice, setDeletionNotice] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void getAccountProfile(controller.signal)
      .then(({ data }) => {
        if (!controller.signal.aborted) setProfile(data);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setProfileError(accountErrorMessage(error, genericProfileError));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setProfileLoading(false);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (deletionRequestedAt === null) return;
    const updateTimeLeft = () => {
      setSecondsLeft(Math.max(0, Math.ceil((deletionRequestedAt + 10 * 60_000 - Date.now()) / 1000)));
    };
    updateTimeLeft();
    const timer = window.setInterval(updateTimeLeft, 1000);
    return () => window.clearInterval(timer);
  }, [deletionRequestedAt]);

  async function submitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordError('');
    setPasswordNotice('');
    const byteLength = new TextEncoder().encode(newPassword).length;
    if (byteLength < 8 || byteLength > 72) {
      setPasswordError('Mật khẩu mới phải dài từ 8 đến 72 byte UTF-8.');
      return;
    }
    if (newPassword !== passwordConfirmation) {
      setPasswordError('Mật khẩu nhập lại chưa khớp.');
      return;
    }

    setPasswordBusy(true);
    try {
      await changeAccountPassword({ currentPassword: password, newPassword });
      setPassword('');
      setNewPassword('');
      setPasswordConfirmation('');
      setPasswordNotice('Mật khẩu đã được cập nhật.');
    } catch (error: unknown) {
      setPasswordError(
        accountErrorMessage(error, 'Không thể đổi mật khẩu. Vui lòng thử lại.'),
      );
    } finally {
      setPasswordBusy(false);
    }
  }

  async function sendDeletionCode() {
    setDeletionError('');
    setDeletionNotice('');
    setDeletionBusy(true);
    try {
      await requestAccountDeletion();
      const requestedAt = Date.now();
      setDeletionRequestedAt(requestedAt);
      setDeletionCode('');
      setDeletionNotice(
        `Mã xác nhận đã được gửi đến email tài khoản lúc ${formatAccountDateTime(new Date(requestedAt))}.`,
      );
    } catch (error: unknown) {
      setDeletionError(
        accountErrorMessage(error, 'Không thể gửi mã xác nhận. Vui lòng thử lại.'),
      );
    } finally {
      setDeletionBusy(false);
    }
  }

  async function submitDeletion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setDeletionError('');
    setDeletionNotice('');
    if (!/^\d{6}$/.test(deletionCode)) {
      setDeletionError('Mã xác nhận phải gồm 6 chữ số.');
      return;
    }
    setDeletionBusy(true);
    try {
      await confirmAccountDeletion({ code: deletionCode });
      setDeletionNotice('Tài khoản đã được xóa.');
      window.dispatchEvent(new Event('health-account-logout'));
      window.location.hash = '#login';
    } catch (error: unknown) {
      setDeletionError(
        accountErrorMessage(error, 'Không thể xóa tài khoản. Vui lòng kiểm tra mã và thử lại.'),
      );
    } finally {
      setDeletionBusy(false);
    }
  }

  return (
    <main id="main-content" className="account-page-main" tabIndex={-1}>
      <div className="account-page-heading">
        <p className="account-eyebrow">THÔNG TIN CÁ NHÂN</p>
        <h1 id="heading-accounts">Tài khoản của bạn</h1>
        <p>Quản lý thông tin đăng nhập và các lựa chọn bảo mật cho tài khoản.</p>
      </div>

      <div className="account-management-grid">
        <section className="account-card" aria-labelledby="account-profile-heading">
          <div className="account-card-heading">
            <div>
              <p className="account-eyebrow">HỒ SƠ</p>
              <h2 id="account-profile-heading">Thông tin tài khoản</h2>
            </div>
            <span className="account-card-icon" aria-hidden="true">
              ◉
            </span>
          </div>
          {profileLoading ? (
            <p className="account-loading" role="status">
              Đang tải thông tin tài khoản…
            </p>
          ) : profileError ? (
            <div className="account-error-block">
              <p role="alert">{profileError}</p>
              <button
                type="button"
                className="account-secondary-button"
                onClick={() => window.location.reload()}
              >
                Tải lại trang
              </button>
            </div>
          ) : profile ? (
            <AccountProfileSummary profile={profile} />
          ) : null}
        </section>

        <section className="account-card" aria-labelledby="account-password-heading">
          <div className="account-card-heading">
            <div>
              <p className="account-eyebrow">BẢO MẬT</p>
              <h2 id="account-password-heading">Đổi mật khẩu</h2>
            </div>
            <span className="account-card-icon" aria-hidden="true">
              ◈
            </span>
          </div>
          <p className="account-card-description">
            Nhập mật khẩu hiện tại để xác nhận. Mật khẩu mới cần từ 8 đến 72 byte UTF-8.
          </p>
          <form className="account-form" onSubmit={(event) => void submitPassword(event)}>
            <label>
              Mật khẩu hiện tại
              <input
                type="password"
                autoComplete="current-password"
                required
                value={password}
                disabled={passwordBusy}
                onChange={(event) => setPassword(event.currentTarget.value)}
              />
            </label>
            <label>
              Mật khẩu mới
              <input
                type="password"
                autoComplete="new-password"
                required
                value={newPassword}
                disabled={passwordBusy}
                onChange={(event) => setNewPassword(event.currentTarget.value)}
              />
            </label>
            <label>
              Nhập lại mật khẩu mới
              <input
                type="password"
                autoComplete="new-password"
                required
                value={passwordConfirmation}
                disabled={passwordBusy}
                onChange={(event) => setPasswordConfirmation(event.currentTarget.value)}
              />
            </label>
            {passwordError && (
              <p className="account-alert" role="alert">
                {passwordError}
              </p>
            )}
            {passwordNotice && (
              <p className="account-notice" role="status">
                {passwordNotice}
              </p>
            )}
            <button type="submit" className="account-primary-button" disabled={passwordBusy}>
              {passwordBusy ? 'Đang cập nhật…' : 'Cập nhật mật khẩu'}
            </button>
          </form>
        </section>

        <section className="account-card account-deletion-card" aria-labelledby="account-delete-heading">
          <div className="account-card-heading">
            <div>
              <p className="account-eyebrow">QUYỀN RIÊNG TƯ</p>
              <h2 id="account-delete-heading">Xóa tài khoản</h2>
            </div>
            <span className="account-card-icon" aria-hidden="true">
              !
            </span>
          </div>
          <p className="account-card-description">
            Yêu cầu mã xác nhận gửi tới email đăng ký. Sau khi xác nhận, tài khoản và dữ liệu liên
            quan sẽ bị xóa; thao tác này không thể hoàn tác.
          </p>
          {deletionNotice && (
            <p className="account-notice" role="status">
              {deletionNotice}
            </p>
          )}
          {deletionError && (
            <p className="account-alert" role="alert">
              {deletionError}
            </p>
          )}
          {deletionRequestedAt === null ? (
            <button
              type="button"
              className="account-danger-button"
              disabled={deletionBusy}
              onClick={() => void sendDeletionCode()}
            >
              {deletionBusy ? 'Đang gửi yêu cầu…' : 'Gửi mã xác nhận'}
            </button>
          ) : (
            <>
              <p className="account-code-expiry">
                Mã có hiệu lực 10 phút, đến {formatAccountDateTime(deletionRequestedAt + 10 * 60_000)}
                {secondsLeft === 0 && ' · Mã có thể đã hết hạn.'}
              </p>
              <form className="account-form" onSubmit={(event) => void submitDeletion(event)}>
                <label>
                  Mã xác nhận 6 số
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    required
                    value={deletionCode}
                    disabled={deletionBusy}
                    onChange={(event) =>
                      setDeletionCode(event.currentTarget.value.replace(/\D/g, '').slice(0, 6))
                    }
                  />
                </label>
                <button
                  type="submit"
                  className="account-danger-button"
                  disabled={deletionBusy || secondsLeft === 0}
                >
                  {deletionBusy ? 'Đang xác nhận…' : 'Xác nhận xóa tài khoản'}
                </button>
              </form>
              <button
                type="button"
                className="account-text-button"
                disabled={deletionBusy}
                onClick={() => void sendDeletionCode()}
              >
                Gửi lại mã
              </button>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
