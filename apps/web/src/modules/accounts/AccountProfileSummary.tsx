import type { AccountProfile } from '../../lib/api';

export function AccountProfileSummary({ profile }: { profile: AccountProfile }) {
  return (
    <dl className="account-profile-details">
      <div>
        <dt>Họ tên</dt>
        <dd>{profile.displayName}</dd>
      </div>
      <div>
        <dt>Email</dt>
        <dd>{profile.email}</dd>
      </div>
      <div>
        <dt>Số điện thoại</dt>
        <dd>{profile.phoneNumber || 'Chưa cập nhật'}</dd>
      </div>
    </dl>
  );
}
