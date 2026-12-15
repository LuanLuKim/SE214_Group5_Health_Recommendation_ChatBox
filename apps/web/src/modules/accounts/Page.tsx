import { useEffect, useState, type FormEvent } from 'react';
import {
  changeAccountPassword,
  confirmAccountDeletion,
  getAccountProfile,
  getAccountSession,
  getCurrentTerms,
  requestAccountDeletion,
  updateAccountProfile,
  type AccountProfile,
} from '../../lib/api';
import { accountErrorMessage, formatAccountDateTime } from './account-display';
import { AccountDeletionDialog } from './AccountDeletionDialog';

const genericProfileError = 'Không thể tải thông tin tài khoản. Vui lòng thử lại.';
const avatarFallback = new URL('../../assets/accounts/avatar-vo-ngoc-tai.png', import.meta.url)
  .href;
const userIcon = new URL('../../assets/accounts/icon-user.svg', import.meta.url).href;
const lockIcon = new URL('../../assets/accounts/icon-lock.svg', import.meta.url).href;
const shieldIcon = new URL('../../assets/accounts/icon-shield.svg', import.meta.url).href;
const privacyShieldIcon = new URL('../../assets/accounts/icon-privacy-shield.svg', import.meta.url)
  .href;
const cameraIcon = new URL('../../assets/accounts/icon-camera.svg', import.meta.url).href;
const checkIcon = new URL('../../assets/accounts/icon-check.svg', import.meta.url).href;
const trashIcon = new URL('../../assets/accounts/icon-trash.svg', import.meta.url).href;
const eyeIcon = new URL('../../assets/accounts/icon-eye.svg', import.meta.url).href;

type AccountTab = 'profile' | 'password' | 'privacy';
type TermsStatus = {
  accepted: boolean;
  version: string | null;
  effectiveDate: string;
};

const accountTabs: { id: AccountTab; label: string; icon: string }[] = [
  { id: 'profile', label: 'Thông tin cá nhân', icon: userIcon },
  { id: 'password', label: 'Đổi mật khẩu', icon: lockIcon },
  { id: 'privacy', label: 'Quyền riêng tư & Xóa tài khoản', icon: shieldIcon },
];

function formatPhoneNumber(phoneNumber: string | null) {
  if (!phoneNumber) return '';
  const vietnameseNumber = phoneNumber.match(/^(\+84)(\d{3})(\d{3})(\d{3})$/);
  return vietnameseNumber
    ? `${vietnameseNumber[1]} ${vietnameseNumber[2]} ${vietnameseNumber[3]} ${vietnameseNumber[4]}`
    : phoneNumber;
}

function formatTermsDate(date: string) {
  const match = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : date;
}

function PasswordField({
  label,
  value,
  autoComplete,
  disabled,
  onChange,
}: {
  label: string;
  value: string;
  autoComplete: 'current-password' | 'new-password';
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <label className="account-form-label">
      {label}
      <span className="account-password-input">
        <input
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          required
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.currentTarget.value)}
        />
        <button
          type="button"
          aria-label={`${visible ? 'Ẩn' : 'Hiện'} ${label.toLowerCase()}`}
          onClick={() => setVisible((current) => !current)}
        >
          <img src={eyeIcon} alt="" />
        </button>
      </span>
    </label>
  );
}

export default function Page() {
  const [tab, setTab] = useState<AccountTab>('profile');
  const [profile, setProfile] = useState<AccountProfile | null>(null);
  const [profileError, setProfileError] = useState('');
  const [profileLoading, setProfileLoading] = useState(true);
  const [displayName, setDisplayName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileNotice, setProfileNotice] = useState('');
  const [profileSaveError, setProfileSaveError] = useState('');
  const [showProfileToast, setShowProfileToast] = useState(false);
  const [termsStatus, setTermsStatus] = useState<TermsStatus | null>(null);
  const [termsError, setTermsError] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [passwordNotice, setPasswordNotice] = useState('');
  const [deletionRequestedAt, setDeletionRequestedAt] = useState<number | null>(null);
  const [deletionResendAt, setDeletionResendAt] = useState<number | null>(null);
  const [deletionDigits, setDeletionDigits] = useState(['', '', '', '', '', '']);
  const [deletionBusy, setDeletionBusy] = useState(false);
  const [deletionError, setDeletionError] = useState('');
  const [deletionDialogOpen, setDeletionDialogOpen] = useState(false);
  const [deletionSecondsLeft, setDeletionSecondsLeft] = useState(0);
  const [resendSecondsLeft, setResendSecondsLeft] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void getAccountProfile(controller.signal)
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        setProfile(data);
        setDisplayName(data.displayName);
        setPhoneNumber(formatPhoneNumber(data.phoneNumber));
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
    const controller = new AbortController();
    void Promise.all([getAccountSession(controller.signal), getCurrentTerms(controller.signal)])
      .then(([{ data: session }, { data: terms }]) => {
        if (!controller.signal.aborted) {
          setTermsStatus({
            accepted: session.currentTermsAccepted,
            version: session.currentTermsVersion,
            effectiveDate: terms.effectiveDate,
          });
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setTermsError(
            accountErrorMessage(error, 'Không thể tải thông tin điều khoản. Vui lòng thử lại.'),
          );
        }
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (deletionRequestedAt === null) return;
    const updateTimeLeft = () => {
      const now = Date.now();
      setDeletionSecondsLeft(
        Math.max(0, Math.ceil((deletionRequestedAt + 10 * 60_000 - now) / 1000)),
      );
      setResendSecondsLeft(
        deletionResendAt === null ? 0 : Math.max(0, Math.ceil((deletionResendAt - now) / 1000)),
      );
    };
    updateTimeLeft();
    const timer = window.setInterval(updateTimeLeft, 1000);
    return () => window.clearInterval(timer);
  }, [deletionRequestedAt, deletionResendAt]);

  async function submitProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileSaveError('');
    setProfileNotice('');
    setShowProfileToast(false);
    const normalizedName = displayName.trim();
    const normalizedPhone = phoneNumber.trim().replace(/\s/g, '');
    if (!normalizedName || normalizedName.length > 100) {
      setProfileSaveError('Họ tên phải có từ 1 đến 100 ký tự.');
      return;
    }
    if (normalizedPhone && !/^\+?[0-9]{7,15}$/.test(normalizedPhone)) {
      setProfileSaveError('Số điện thoại phải có từ 7 đến 15 chữ số.');
      return;
    }

    setProfileBusy(true);
    try {
      const { data } = await updateAccountProfile({
        displayName: normalizedName,
        phoneNumber: normalizedPhone || null,
        avatarUrl: profile?.avatarUrl ?? null,
      });
      setProfile(data);
      setDisplayName(data.displayName);
      setPhoneNumber(formatPhoneNumber(data.phoneNumber));
      setProfileNotice('Thông tin hồ sơ đã được cập nhật.');
      setShowProfileToast(true);
    } catch (error: unknown) {
      setProfileSaveError(
        accountErrorMessage(error, 'Không thể lưu thông tin tài khoản. Vui lòng thử lại.'),
      );
    } finally {
      setProfileBusy(false);
    }
  }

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
      setPasswordError(accountErrorMessage(error, 'Không thể đổi mật khẩu. Vui lòng thử lại.'));
    } finally {
      setPasswordBusy(false);
    }
  }

  async function sendDeletionCode() {
    setDeletionError('');
    setDeletionBusy(true);
    try {
      await requestAccountDeletion();
      const requestedAt = Date.now();
      setDeletionRequestedAt(requestedAt);
      setDeletionResendAt(requestedAt + 60_000);
      setDeletionDigits(['', '', '', '', '', '']);
      setDeletionDialogOpen(true);
    } catch (error: unknown) {
      setDeletionError(accountErrorMessage(error, 'Không thể gửi mã xác nhận. Vui lòng thử lại.'));
    } finally {
      setDeletionBusy(false);
    }
  }

  async function handleDeletionRequest() {
    setDeletionError('');
    if (deletionRequestedAt !== null && deletionSecondsLeft > 0) {
      setDeletionDialogOpen(true);
      return;
    }
    await sendDeletionCode();
  }

  async function submitDeletion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setDeletionError('');
    const code = deletionDigits.join('');
    if (!/^\d{6}$/.test(code)) {
      setDeletionError('Mã xác nhận phải gồm 6 chữ số.');
      return;
    }
    setDeletionBusy(true);
    try {
      await confirmAccountDeletion({ code });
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

  const pageHeading =
    tab === 'profile'
      ? 'Tài khoản cá nhân'
      : tab === 'password'
        ? 'Bảo mật tài khoản'
        : 'Quyền riêng tư';
  const pageDescription =
    tab === 'profile'
      ? 'Quản lý thông tin và bảo vệ dữ liệu của bạn.'
      : tab === 'password'
        ? 'Cập nhật mật khẩu để bảo vệ quyền truy cập tài khoản.'
        : 'Quản lý điều khoản và quyền kiểm soát dữ liệu cá nhân.';

  return (
    <div className="account-page-main">
      <div className="account-page-heading">
        <h1 id="heading-accounts">{pageHeading}</h1>
        <p>{pageDescription}</p>
      </div>

      <div className="account-management-grid">
        <aside className="account-sidebar">
          <nav className="account-navigation" aria-label="Cài đặt tài khoản">
            {accountTabs.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`account-navigation-item${tab === item.id ? ' is-active' : ''}`}
                aria-current={tab === item.id ? 'page' : undefined}
                onClick={() => setTab(item.id)}
              >
                <span className="account-navigation-icon" aria-hidden="true">
                  <img src={item.icon} alt="" />
                </span>
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
          <div className="account-privacy-note">
            <img src={privacyShieldIcon} alt="" />
            <strong>Riêng tư là ưu tiên</strong>
            <p>Bạn luôn có quyền kiểm soát thông tin sức khỏe của mình.</p>
          </div>
        </aside>

        <section
          className={`account-card account-card--${tab}`}
          aria-labelledby="account-panel-heading"
        >
          {tab === 'profile' && (
            <>
              <div className="account-panel-heading">
                <h2 id="account-panel-heading">Thông tin cá nhân</h2>
                <p>Cập nhật thông tin để tôi đồng hành tốt hơn.</p>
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
                <form
                  className="account-profile-form"
                  onSubmit={(event) => void submitProfile(event)}
                >
                  <div className="account-avatar-row">
                    <span className="account-profile-avatar">
                      <img src={profile.avatarUrl || avatarFallback} alt="" />
                    </span>
                    <span className="account-avatar-badge" aria-hidden="true">
                      <img src={cameraIcon} alt="" />
                    </span>
                    <span className="account-avatar-description">
                      <strong>{profile.displayName}</strong>
                      <span>Ảnh đại diện từ hồ sơ tài khoản</span>
                    </span>
                  </div>
                  <label className="account-form-label">
                    Họ và tên hiển thị
                    <input
                      type="text"
                      autoComplete="name"
                      maxLength={100}
                      required
                      value={displayName}
                      disabled={profileBusy}
                      onChange={(event) => setDisplayName(event.currentTarget.value)}
                    />
                  </label>
                  <label className="account-form-label account-email-field">
                    <span className="account-email-label">
                      <span>Email</span>
                      <span className="account-verified-label">
                        <img src={checkIcon} alt="" />
                        Đã xác minh
                      </span>
                    </span>
                    <input type="email" value={profile.email} readOnly aria-readonly="true" />
                  </label>
                  <label className="account-form-label">
                    Số điện thoại
                    <input
                      type="tel"
                      autoComplete="tel"
                      value={phoneNumber}
                      disabled={profileBusy}
                      onChange={(event) => setPhoneNumber(event.currentTarget.value)}
                    />
                  </label>
                  <div className="account-profile-actions">
                    {profileSaveError && (
                      <p className="account-alert" role="alert">
                        {profileSaveError}
                      </p>
                    )}
                    {profileNotice && !showProfileToast && (
                      <p className="account-notice" role="status">
                        {profileNotice}
                      </p>
                    )}
                    <button
                      type="submit"
                      className="account-primary-button"
                      disabled={profileBusy || !profile}
                    >
                      {profileBusy ? 'Đang lưu…' : 'Lưu thay đổi'}
                    </button>
                  </div>
                </form>
              ) : null}
            </>
          )}

          {tab === 'password' && (
            <>
              <div className="account-panel-heading">
                <h2 id="account-panel-heading">Đổi mật khẩu</h2>
                <p>Sử dụng mật khẩu riêng để bảo vệ tài khoản.</p>
              </div>
              <form
                className="account-password-form"
                onSubmit={(event) => void submitPassword(event)}
              >
                <PasswordField
                  label="Mật khẩu hiện tại"
                  autoComplete="current-password"
                  value={password}
                  disabled={passwordBusy}
                  onChange={setPassword}
                />
                <PasswordField
                  label="Mật khẩu mới"
                  autoComplete="new-password"
                  value={newPassword}
                  disabled={passwordBusy}
                  onChange={setNewPassword}
                />
                <PasswordField
                  label="Nhập lại mật khẩu mới"
                  autoComplete="new-password"
                  value={passwordConfirmation}
                  disabled={passwordBusy}
                  onChange={setPasswordConfirmation}
                />
                <p className="account-password-hint">
                  Từ 8 đến 72 byte UTF-8. Không dùng lại mật khẩu cũ.
                </p>
                <div className="account-password-actions">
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
                </div>
              </form>
            </>
          )}

          {tab === 'privacy' && (
            <>
              <div className="account-panel-heading">
                <h2 id="account-panel-heading">Quyền riêng tư &amp; Xóa tài khoản</h2>
                <p>Minh bạch về dữ liệu, chủ động với quyền riêng tư.</p>
              </div>
              <div className="account-terms-card">
                <img src={privacyShieldIcon} alt="" />
                <div>
                  <strong>Phiên bản điều khoản đã chấp thuận:</strong>
                  {termsError ? (
                    <p role="alert">{termsError}</p>
                  ) : termsStatus ? (
                    <p>
                      {termsStatus.accepted && termsStatus.version
                        ? `${termsStatus.version} · hiệu lực từ ${formatTermsDate(termsStatus.effectiveDate)}`
                        : 'Chưa chấp thuận điều khoản hiện hành.'}
                    </p>
                  ) : (
                    <p role="status">Đang tải thông tin điều khoản…</p>
                  )}
                </div>
              </div>
              <section className="account-delete-card" aria-labelledby="account-delete-heading">
                <div className="account-delete-title">
                  <img src={trashIcon} alt="" />
                  <h3 id="account-delete-heading">Xóa tài khoản vĩnh viễn</h3>
                </div>
                <p>
                  Thao tác này sẽ xóa toàn bộ hồ sơ sức khỏe, lịch sử thói quen và hội thoại. Không
                  thể khôi phục.
                </p>
                {deletionError && !deletionDialogOpen && (
                  <p className="account-alert" role="alert">
                    {deletionError}
                  </p>
                )}
                <button
                  type="button"
                  className="account-danger-button"
                  disabled={deletionBusy}
                  onClick={() => void handleDeletionRequest()}
                >
                  {deletionBusy
                    ? 'Đang gửi yêu cầu…'
                    : deletionRequestedAt !== null && deletionSecondsLeft > 0
                      ? 'Mở xác nhận xóa tài khoản'
                      : 'Yêu cầu xóa tài khoản'}
                </button>
              </section>
            </>
          )}
        </section>
      </div>

      <p className="account-page-note">Sức khỏe AI · Thông tin của bạn được bảo vệ</p>

      {showProfileToast && (
        <button
          type="button"
          className="account-success-toast"
          aria-label="Đóng thông báo lưu thành công"
          onClick={() => setShowProfileToast(false)}
        >
          <span aria-hidden="true">✓</span>
          <span>
            <strong>Đã lưu thay đổi</strong>
            <small>Thông tin của bạn đã được cập nhật.</small>
          </span>
        </button>
      )}

      {deletionDialogOpen && profile && (
        <AccountDeletionDialog
          email={profile.email}
          digits={deletionDigits}
          busy={deletionBusy}
          error={deletionError}
          secondsLeft={deletionSecondsLeft}
          resendSecondsLeft={resendSecondsLeft}
          onClose={() => setDeletionDialogOpen(false)}
          onDigitsChange={setDeletionDigits}
          onResend={() => void sendDeletionCode()}
          onConfirm={(event) => void submitDeletion(event)}
        />
      )}
    </div>
  );
}
