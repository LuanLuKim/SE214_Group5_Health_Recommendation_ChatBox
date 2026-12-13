import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  createAdminPermission,
  createAdminRole,
  createAdminUser,
  deleteAdminPermission,
  deleteAdminRole,
  getAdminAuditLogs,
  getAdminPermissions,
  getAdminRoles,
  getAdminUsers,
  setAdminRolePermissions,
  setAdminUserRoles,
  setAdminUserStatus,
  updateAdminPermission,
  updateAdminRole,
  type AdminAuditLog,
  type AdminPermission,
  type AdminRole,
  type AdminUser,
  type ApiPage,
} from '../../lib/api';
import { adminErrorMessage, formatAdminDate, formatAdminDateTime } from './user-admin-format';
import './user-admin.css';

type UserAdminTab = 'users' | 'roles' | 'audit';
const pageSize = 4;
const auditPageSize = 4;
const roleMatrixOrder = ['GUEST', 'USER', 'CONTENT_EXPERT', 'ADMIN'];

function message(error: unknown, fallback: string) {
  return adminErrorMessage(error, fallback);
}

function updateUser(items: AdminUser[], updated: AdminUser) {
  return items.map((item) => (item.id === updated.id ? updated : item));
}

function auditActionLabel(action: string) {
  const labels: Record<string, string> = {
    USER_CREATED: 'Tạo tài khoản',
    USER_STATUS_CHANGED: 'Thay đổi trạng thái tài khoản',
    USER_ROLES_CHANGED: 'Cập nhật vai trò',
    ROLE_CREATED: 'Tạo vai trò',
    ROLE_UPDATED: 'Cập nhật vai trò',
    ROLE_DELETED: 'Xóa vai trò',
    ROLE_PERMISSIONS_CHANGED: 'Cập nhật quyền vai trò',
    PERMISSION_CREATED: 'Tạo quyền',
    PERMISSION_UPDATED: 'Cập nhật quyền',
    PERMISSION_DELETED: 'Xóa quyền',
  };
  return labels[action] ?? action.replaceAll('_', ' ');
}

export default function UserAdministration({
  currentUserId,
  onTabChange,
  initialTab = 'users',
}: {
  currentUserId: string;
  onTabChange: (tab: UserAdminTab) => void;
  initialTab?: UserAdminTab;
}) {
  const [activeTab, setActiveTab] = useState<UserAdminTab>(initialTab);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [pageData, setPageData] = useState<ApiPage<AdminUser> | null>(null);
  const [page, setPage] = useState(0);
  const [searchText, setSearchText] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [userLoading, setUserLoading] = useState(true);
  const [userError, setUserError] = useState('');
  const [totalAccountCount, setTotalAccountCount] = useState<number | null>(null);
  const [lockedCount, setLockedCount] = useState<number | null>(null);
  const [lockedCountLoading, setLockedCountLoading] = useState(true);
  const [lockedCountError, setLockedCountError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [reloadUsers, setReloadUsers] = useState(0);
  const [createUserOpen, setCreateUserOpen] = useState(false);
  const [createUserRole, setCreateUserRole] = useState('USER');
  const [roles, setRoles] = useState<AdminRole[]>([]);
  const [permissions, setPermissions] = useState<AdminPermission[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState('');
  const [busyUser, setBusyUser] = useState('');
  const [confirmingStatusUser, setConfirmingStatusUser] = useState<AdminUser | null>(null);
  const [editingUser, setEditingUser] = useState('');
  const [roleDraft, setRoleDraft] = useState<string[]>([]);
  const [createUserForm, setCreateUserForm] = useState({
    email: '',
    displayName: '',
    password: '',
  });
  const [creatingUser, setCreatingUser] = useState(false);
  const [selectedRoleKey, setSelectedRoleKey] = useState('');
  const [roleName, setRoleName] = useState('');
  const [roleDescription, setRoleDescription] = useState('');
  const [rolePermissionDraft, setRolePermissionDraft] = useState<string[]>([]);
  const [savingRole, setSavingRole] = useState(false);
  const [newRole, setNewRole] = useState({ key: '', name: '', description: '' });
  const [newRolePermissions, setNewRolePermissions] = useState<string[]>([]);
  const [creatingRole, setCreatingRole] = useState(false);
  const [selectedPermissionKey, setSelectedPermissionKey] = useState('');
  const [permissionName, setPermissionName] = useState('');
  const [permissionDescription, setPermissionDescription] = useState('');
  const [newPermission, setNewPermission] = useState({ key: '', name: '', description: '' });
  const [savingPermission, setSavingPermission] = useState(false);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [auditData, setAuditData] = useState<ApiPage<AdminAuditLog> | null>(null);
  const [auditPage, setAuditPage] = useState(0);
  const [auditFilters, setAuditFilters] = useState({ action: '', targetId: '' });
  const [auditSearchText, setAuditSearchText] = useState({ action: '', targetId: '' });
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState('');

  useEffect(() => {
    onTabChange(activeTab);
  }, [activeTab, onTabChange]);

  useEffect(() => {
    const controller = new AbortController();
    setUserLoading(true);
    setUserError('');
    getAdminUsers(
      { q: query, status: statusFilter, role: roleFilter, page, size: pageSize },
      controller.signal,
    )
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        setUsers(data.items);
        setPageData(data);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setUserError(message(error, 'Không thể tải danh sách người dùng.'));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setUserLoading(false);
      });
    return () => controller.abort();
  }, [page, query, reloadUsers, roleFilter, statusFilter]);

  useEffect(() => {
    const controller = new AbortController();
    setLockedCountLoading(true);
    setLockedCountError('');
    Promise.all([
      getAdminUsers({ page: 0, size: 1 }, controller.signal),
      getAdminUsers({ status: 'LOCKED', page: 0, size: 1 }, controller.signal),
    ])
      .then(([allAccounts, lockedAccounts]) => {
        if (!controller.signal.aborted) {
          setTotalAccountCount(allAccounts.data.total);
          setLockedCount(lockedAccounts.data.total);
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setTotalAccountCount(null);
          setLockedCount(null);
          setLockedCountError(message(error, 'Không thể tải thống kê tài khoản.'));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLockedCountLoading(false);
      });
    return () => controller.abort();
  }, [reloadUsers]);

  useEffect(() => {
    const controller = new AbortController();
    setCatalogLoading(true);
    setCatalogError('');
    Promise.all([getAdminRoles(controller.signal), getAdminPermissions(controller.signal)])
      .then(([roleResponse, permissionResponse]) => {
        if (controller.signal.aborted) return;
        setRoles(roleResponse.data);
        setPermissions(permissionResponse.data);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setCatalogError(message(error, 'Không thể tải danh sách vai trò và quyền.'));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setCatalogLoading(false);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (activeTab !== 'audit') return;
    const controller = new AbortController();
    setAuditLoading(true);
    setAuditError('');
    getAdminAuditLogs({ ...auditFilters, page: auditPage, size: auditPageSize }, controller.signal)
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        setAuditLogs(data.items);
        setAuditData(data);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setAuditError(message(error, 'Không thể tải nhật ký kiểm toán.'));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setAuditLoading(false);
      });
    return () => controller.abort();
  }, [activeTab, auditFilters, auditPage]);

  const selectedRole = useMemo(
    () => roles.find((role) => role.key === selectedRoleKey) ?? roles[0],
    [roles, selectedRoleKey],
  );
  const selectedPermission = useMemo(
    () => permissions.find((permission) => permission.key === selectedPermissionKey),
    [permissions, selectedPermissionKey],
  );

  useEffect(() => {
    if (!selectedRole) return;
    setSelectedRoleKey(selectedRole.key);
    setRoleName(selectedRole.name);
    setRoleDescription(selectedRole.description);
    setRolePermissionDraft(selectedRole.permissions);
  }, [selectedRole]);

  useEffect(() => {
    if (!selectedPermission) return;
    setSelectedPermissionKey(selectedPermission.key);
    setPermissionName(selectedPermission.name);
    setPermissionDescription(selectedPermission.description);
  }, [selectedPermission]);

  function clearFeedback() {
    setNotice('');
    setActionError('');
  }

  function reloadCatalog() {
    setCatalogLoading(true);
    setCatalogError('');
    Promise.all([getAdminRoles(), getAdminPermissions()])
      .then(([roleResponse, permissionResponse]) => {
        setRoles(roleResponse.data);
        setPermissions(permissionResponse.data);
      })
      .catch((error: unknown) => {
        setCatalogError(message(error, 'Không thể tải danh sách vai trò và quyền.'));
      })
      .finally(() => setCatalogLoading(false));
  }

  async function submitCreateUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    clearFeedback();
    setCreatingUser(true);
    try {
      const { data } = await createAdminUser(createUserForm);
      if (createUserRole !== 'USER') {
        try {
          await setAdminUserRoles(data.id, [createUserRole]);
        } catch (error) {
          setCreateUserForm({ email: '', displayName: '', password: '' });
          setCreateUserOpen(false);
          setPage(0);
          setReloadUsers((version) => version + 1);
          setActionError(
            `Đã tạo tài khoản nhưng không thể cấp vai trò: ${message(error, 'vui lòng thử lại.')}`,
          );
          return;
        }
      }
      setCreateUserForm({ email: '', displayName: '', password: '' });
      setCreateUserRole('USER');
      setCreateUserOpen(false);
      setPage(0);
      setReloadUsers((version) => version + 1);
      setNotice('Đã tạo tài khoản người dùng.');
    } catch (error) {
      setActionError(message(error, 'Không thể tạo tài khoản người dùng.'));
    } finally {
      setCreatingUser(false);
    }
  }

  async function changeUserStatus(user: AdminUser) {
    clearFeedback();
    setBusyUser(user.id);
    const status = user.status === 'ACTIVE' ? 'LOCKED' : 'ACTIVE';
    try {
      const { data } = await setAdminUserStatus(user.id, status);
      setUsers((current) => updateUser(current, data));
      setReloadUsers((version) => version + 1);
      setConfirmingStatusUser(null);
      setNotice(status === 'LOCKED' ? 'Đã khóa tài khoản.' : 'Đã mở khóa tài khoản.');
    } catch (error) {
      setActionError(message(error, 'Không thể cập nhật trạng thái tài khoản.'));
    } finally {
      setBusyUser('');
    }
  }

  async function saveUserRoles(user: AdminUser) {
    clearFeedback();
    setBusyUser(user.id);
    try {
      const { data } = await setAdminUserRoles(user.id, roleDraft);
      setUsers((current) => updateUser(current, data));
      setEditingUser('');
      setReloadUsers((version) => version + 1);
      setNotice('Đã cập nhật vai trò người dùng.');
    } catch (error) {
      setActionError(message(error, 'Không thể cập nhật vai trò người dùng.'));
    } finally {
      setBusyUser('');
    }
  }

  async function saveRole(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedRole) return;
    clearFeedback();
    setSavingRole(true);
    try {
      if (roleName !== selectedRole.name || roleDescription !== selectedRole.description) {
        await updateAdminRole(selectedRole.key, { name: roleName, description: roleDescription });
      }
      if (
        selectedRole.key !== 'ADMIN' &&
        JSON.stringify([...rolePermissionDraft].sort()) !==
          JSON.stringify([...selectedRole.permissions].sort())
      ) {
        await setAdminRolePermissions(selectedRole.key, rolePermissionDraft);
      }
      reloadCatalog();
      setNotice('Đã lưu thay đổi vai trò.');
    } catch (error) {
      setActionError(message(error, 'Không thể lưu thay đổi vai trò.'));
      reloadCatalog();
    } finally {
      setSavingRole(false);
    }
  }

  async function submitCreateRole(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    clearFeedback();
    setCreatingRole(true);
    try {
      const { data } = await createAdminRole({
        ...newRole,
        key: newRole.key.trim().toUpperCase(),
        permissions: newRolePermissions,
      });
      setRoles((current) => [...current, data]);
      setSelectedRoleKey(data.key);
      setNewRole({ key: '', name: '', description: '' });
      setNewRolePermissions([]);
      setNotice('Đã tạo vai trò mới.');
    } catch (error) {
      setActionError(message(error, 'Không thể tạo vai trò.'));
    } finally {
      setCreatingRole(false);
    }
  }

  async function removeRole(role: AdminRole) {
    if (!window.confirm(`Xóa vai trò "${role.name}"?`)) return;
    clearFeedback();
    try {
      await deleteAdminRole(role.key);
      setRoles((current) => current.filter((item) => item.key !== role.key));
      setSelectedRoleKey('');
      setNotice('Đã xóa vai trò.');
    } catch (error) {
      setActionError(message(error, 'Không thể xóa vai trò.'));
    }
  }

  async function submitCreatePermission(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    clearFeedback();
    setSavingPermission(true);
    try {
      const { data } = await createAdminPermission({
        ...newPermission,
        key: newPermission.key.trim().toUpperCase(),
      });
      setPermissions((current) => [...current, data]);
      setSelectedPermissionKey(data.key);
      setNewPermission({ key: '', name: '', description: '' });
      setNotice('Đã tạo quyền mới.');
    } catch (error) {
      setActionError(message(error, 'Không thể tạo quyền mới.'));
    } finally {
      setSavingPermission(false);
    }
  }

  async function savePermission(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedPermission) return;
    clearFeedback();
    setSavingPermission(true);
    try {
      const { data } = await updateAdminPermission(selectedPermission.key, {
        name: permissionName,
        description: permissionDescription,
      });
      setPermissions((current) => current.map((item) => (item.key === data.key ? data : item)));
      setNotice('Đã cập nhật quyền.');
    } catch (error) {
      setActionError(message(error, 'Không thể cập nhật quyền.'));
    } finally {
      setSavingPermission(false);
    }
  }

  async function removePermission(permission: AdminPermission) {
    if (!window.confirm(`Xóa quyền "${permission.name}"?`)) return;
    clearFeedback();
    try {
      await deleteAdminPermission(permission.key);
      setPermissions((current) => current.filter((item) => item.key !== permission.key));
      setSelectedPermissionKey('');
      setNotice('Đã xóa quyền.');
      reloadCatalog();
    } catch (error) {
      setActionError(message(error, 'Không thể xóa quyền.'));
    }
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(0);
    setQuery(searchText.trim());
  }

  function submitAuditSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuditPage(0);
    setAuditFilters({ ...auditSearchText, targetId: auditSearchText.targetId.trim() });
  }

  function togglePermission(
    value: string,
    checked: boolean,
    selected: string[],
    setSelected: (next: string[]) => void,
  ) {
    setSelected(
      checked ? [...new Set([...selected, value])] : selected.filter((item) => item !== value),
    );
  }

  const lastPage = Math.max(0, Math.ceil((pageData?.total ?? 0) / pageSize) - 1);
  const auditLastPage = Math.max(0, Math.ceil((auditData?.total ?? 0) / auditPageSize) - 1);
  const matrixRoles = [...roles].sort((left, right) => {
    const leftOrder = roleMatrixOrder.indexOf(left.key);
    const rightOrder = roleMatrixOrder.indexOf(right.key);
    return (
      (leftOrder < 0 ? roleMatrixOrder.length : leftOrder) -
      (rightOrder < 0 ? roleMatrixOrder.length : rightOrder)
    );
  });

  return (
    <section className="user-admin" aria-label="Quản trị người dùng và phân quyền">
      <header className="user-admin-heading">
        <h1>
          {activeTab === 'users' ? (
            <>
              <span className="user-admin-desktop-label">Quản trị người dùng &amp; Phân quyền</span>
              <span className="user-admin-mobile-label">Quản trị người dùng</span>
            </>
          ) : activeTab === 'roles' ? (
            'Ma trận phân quyền (RBAC)'
          ) : (
            <>
              <span className="user-admin-desktop-label">Nhật ký kiểm toán (Audit Logs)</span>
              <span className="user-admin-mobile-label">Nhật ký kiểm toán</span>
            </>
          )}
        </h1>
        <p>
          {activeTab === 'users' ? (
            <>
              <span className="user-admin-desktop-label">
                Quản lý tài khoản, kiểm soát quyền và theo dõi thay đổi hệ thống.
              </span>
              <span className="user-admin-mobile-label">Tài khoản và quyền</span>
            </>
          ) : activeTab === 'roles' ? (
            'Quyền truy cập theo vai trò, được kiểm soát tập trung và minh bạch.'
          ) : (
            <>
              <span className="user-admin-desktop-label">
                Chỉ ghi nhận thao tác quản trị và thay đổi quyền truy cập hệ thống.
              </span>
              <span className="user-admin-mobile-label">
                Chỉ ghi nhận thao tác quản trị và thay đổi quyền truy cập hệ thống.
              </span>
            </>
          )}
        </p>
      </header>
      <div className="user-admin-tabs" role="tablist" aria-label="Nội dung quản trị">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'users'}
          onClick={() => setActiveTab('users')}
        >
          Danh sách người dùng
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'roles'}
          onClick={() => setActiveTab('roles')}
        >
          Ma trận phân quyền (RBAC)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'audit'}
          onClick={() => setActiveTab('audit')}
        >
          Nhật ký kiểm toán (Audit Logs)
        </button>
      </div>

      {notice && (
        <p className="user-admin-notice" role="status">
          {notice}
        </p>
      )}
      {(actionError || userError) && (
        <p className="user-admin-error" role="alert">
          {actionError || userError}
        </p>
      )}

      {activeTab === 'users' ? (
        <div className="user-admin-panel user-admin-users-panel">
          <div className="user-admin-metrics" aria-label="Tổng quan tài khoản">
            <article>
              <span>Tổng số tài khoản</span>
              <strong>{lockedCountLoading ? '…' : (totalAccountCount ?? '—')}</strong>
            </article>
            <article>
              <span>Tài khoản bị khóa</span>
              <strong>{lockedCountLoading ? '…' : (lockedCount ?? '—')}</strong>
            </article>
          </div>
          {lockedCountError && (
            <p className="user-admin-error" role="alert">
              {lockedCountError}
            </p>
          )}
          <section className="user-admin-user-panel" aria-label="Danh sách người dùng">
            <form className="user-admin-filters" onSubmit={submitSearch}>
              <label>
                <span>Tìm kiếm</span>
                <input
                  placeholder="Email hoặc tên hiển thị"
                  value={searchText}
                  onChange={(event) => {
                    setSearchText(event.target.value);
                    setQuery(event.target.value.trim());
                    setPage(0);
                  }}
                />
              </label>
              <label>
                <span>Vai trò</span>
                <select
                  value={roleFilter}
                  onChange={(event) => {
                    setRoleFilter(event.target.value);
                    setPage(0);
                  }}
                >
                  <option value="">Tất cả vai trò</option>
                  {roles.map((role) => (
                    <option key={role.key} value={role.key}>
                      {role.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Trạng thái</span>
                <select
                  value={statusFilter}
                  onChange={(event) => {
                    setStatusFilter(event.target.value);
                    setPage(0);
                  }}
                >
                  <option value="">Tất cả trạng thái</option>
                  <option value="ACTIVE">Đang hoạt động</option>
                  <option value="LOCKED">Đã khóa</option>
                </select>
              </label>
              <button
                className="user-admin-create-trigger"
                type="button"
                onClick={() => {
                  clearFeedback();
                  setCreateUserOpen(true);
                }}
              >
                <span aria-hidden="true">＋</span>Tạo tài khoản mới
              </button>
            </form>
            <div className="user-admin-mobile-status" aria-label="Lọc trạng thái">
              {[
                { value: '', label: 'Tất cả' },
                { value: 'ACTIVE', label: 'Hoạt động' },
                { value: 'LOCKED', label: 'Đã khóa' },
              ].map((option) => (
                <button
                  key={option.value || 'all'}
                  type="button"
                  aria-pressed={statusFilter === option.value}
                  onClick={() => {
                    setStatusFilter(option.value);
                    setPage(0);
                  }}
                >
                  {option.label}
                </button>
              ))}
            </div>

            {userLoading ? (
              <p className="user-admin-load" role="status">
                Đang tải danh sách người dùng…
              </p>
            ) : userError ? null : users.length === 0 ? (
              <p className="user-admin-empty">Không tìm thấy người dùng phù hợp.</p>
            ) : (
              <>
                <div className="user-admin-table-wrap user-admin-desktop-table">
                  <table className="user-admin-table">
                    <thead>
                      <tr>
                        <th scope="col">Email</th>
                        <th scope="col">Tên hiển thị</th>
                        <th scope="col">Vai trò</th>
                        <th scope="col">Trạng thái</th>
                        <th scope="col">Ngày tạo</th>
                        <th scope="col">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {users.map((user) => (
                        <tr
                          key={user.id}
                          className={user.id === currentUserId ? 'is-current-user' : ''}
                        >
                          <td>{user.email}</td>
                          <td>{user.displayName}</td>
                          <td>
                            <div className="user-admin-badges">
                              {user.roles.length
                                ? user.roles.map((userRole) => (
                                    <span key={userRole}>{userRole}</span>
                                  ))
                                : '—'}
                            </div>
                          </td>
                          <td>
                            <span
                              className={`user-admin-status ${user.status === 'ACTIVE' ? 'is-active' : 'is-locked'}`}
                            >
                              {user.status === 'ACTIVE' ? 'Hoạt động' : 'Đã khóa'}
                            </span>
                          </td>
                          <td>{formatAdminDate(user.createdAt)}</td>
                          <td>
                            {user.id === currentUserId ? (
                              <div className="user-admin-self-action">
                                <button
                                  type="button"
                                  disabled
                                  title="Không thể tự gỡ vai trò quản trị của chính mình."
                                >
                                  Đổi vai trò
                                </button>
                                <small>Không thể tự gỡ quyền Admin của chính mình</small>
                              </div>
                            ) : (
                              <div className="user-admin-actions">
                                <button
                                  className={user.status === 'ACTIVE' ? 'is-danger' : ''}
                                  type="button"
                                  disabled={busyUser === user.id}
                                  onClick={() => {
                                    clearFeedback();
                                    setConfirmingStatusUser(user);
                                  }}
                                >
                                  {busyUser === user.id
                                    ? 'Đang lưu…'
                                    : user.status === 'ACTIVE'
                                      ? 'Khóa'
                                      : 'Mở khóa'}
                                </button>
                                <button
                                  type="button"
                                  disabled={busyUser === user.id}
                                  onClick={() => {
                                    clearFeedback();
                                    setEditingUser(user.id);
                                    setRoleDraft(user.roles);
                                  }}
                                >
                                  Đổi vai trò
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="user-admin-mobile-cards">
                  {users.map((user) => (
                    <article className="user-admin-mobile-card" key={user.id}>
                      <div className="user-admin-mobile-card-heading">
                        <strong>{user.displayName}</strong>
                        <span
                          className={`user-admin-status ${user.status === 'ACTIVE' ? 'is-active' : 'is-locked'}`}
                        >
                          {user.status === 'ACTIVE' ? 'Hoạt động' : 'Đã khóa'}
                        </span>
                      </div>
                      <p>{user.email}</p>
                      <dl>
                        <div>
                          <dt>Vai trò</dt>
                          <dd>{user.roles.join(', ') || '—'}</dd>
                        </div>
                        <div>
                          <dt>Ngày tạo</dt>
                          <dd>{formatAdminDate(user.createdAt)}</dd>
                        </div>
                      </dl>
                      {user.id === currentUserId ? (
                        <p className="user-admin-mobile-self-note">
                          Không thể tự gỡ quyền Admin của chính mình
                        </p>
                      ) : (
                        <div className="user-admin-actions">
                          <button
                            type="button"
                            disabled={busyUser === user.id}
                            onClick={() => {
                              clearFeedback();
                              setEditingUser(user.id);
                              setRoleDraft(user.roles);
                            }}
                          >
                            Đổi vai trò
                          </button>
                          <button
                            className={user.status === 'ACTIVE' ? 'is-danger' : ''}
                            type="button"
                            disabled={busyUser === user.id}
                            onClick={() => {
                              clearFeedback();
                              setConfirmingStatusUser(user);
                            }}
                          >
                            {user.status === 'ACTIVE' ? 'Khóa tài khoản' : 'Mở khóa'}
                          </button>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
                <div className="user-admin-pagination">
                  <span>
                    Hiển thị {Math.min(page * pageSize + 1, pageData?.total ?? 0)}–
                    {Math.min((page + 1) * pageSize, pageData?.total ?? 0)} trong tổng số{' '}
                    {pageData?.total ?? 0} tài khoản
                  </span>
                  <div>
                    <button
                      type="button"
                      disabled={page === 0 || userLoading}
                      onClick={() => setPage((current) => Math.max(0, current - 1))}
                    >
                      ‹
                    </button>
                    <span className="user-admin-page-number">{page + 1}</span>
                    <button
                      type="button"
                      disabled={page >= lastPage || userLoading}
                      onClick={() => setPage((current) => Math.min(lastPage, current + 1))}
                    >
                      ›
                    </button>
                  </div>
                </div>
              </>
            )}
          </section>
          <p className="user-admin-privacy-note">
            <span aria-hidden="true">◇</span>
            Chỉ hiển thị thông tin tài khoản và quyền hệ thống. Không truy cập dữ liệu sức khỏe cá
            nhân.
          </p>
          {createUserOpen && (
            <div
              className="user-admin-modal-backdrop"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) setCreateUserOpen(false);
              }}
              role="presentation"
              onKeyDown={(event) => {
                if (event.key === 'Escape') setCreateUserOpen(false);
              }}
              tabIndex={-1}
            >
              <section
                className="user-admin-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="create-user-heading"
              >
                <h2 id="create-user-heading">Tạo tài khoản mới</h2>
                <p>Tạo tài khoản và cấp vai trò hệ thống phù hợp.</p>
                <form className="user-admin-form" onSubmit={submitCreateUser}>
                  <label>
                    Email
                    <input
                      autoComplete="email"
                      autoFocus
                      maxLength={254}
                      required
                      type="email"
                      value={createUserForm.email}
                      onChange={(event) =>
                        setCreateUserForm((form) => ({ ...form, email: event.target.value }))
                      }
                    />
                  </label>
                  <label>
                    Họ và tên
                    <input
                      autoComplete="name"
                      maxLength={120}
                      required
                      value={createUserForm.displayName}
                      onChange={(event) =>
                        setCreateUserForm((form) => ({ ...form, displayName: event.target.value }))
                      }
                    />
                  </label>
                  <label className="user-admin-wide-field">
                    Mật khẩu tạm thời
                    <input
                      autoComplete="new-password"
                      minLength={12}
                      required
                      type="password"
                      value={createUserForm.password}
                      onChange={(event) =>
                        setCreateUserForm((form) => ({ ...form, password: event.target.value }))
                      }
                    />
                  </label>
                  <label className="user-admin-wide-field">
                    Vai trò
                    <select
                      value={createUserRole}
                      onChange={(event) => setCreateUserRole(event.target.value)}
                    >
                      {roles.map((role) => (
                        <option key={role.key} value={role.key}>
                          {role.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="user-admin-modal-actions user-admin-wide-field">
                    <button
                      type="button"
                      className="user-admin-cancel"
                      onClick={() => setCreateUserOpen(false)}
                    >
                      Hủy
                    </button>
                    <button type="submit" disabled={creatingUser}>
                      {creatingUser ? 'Đang tạo…' : 'Tạo tài khoản'}
                    </button>
                  </div>
                </form>
              </section>
            </div>
          )}
          {editingUser && (
            <div
              className="user-admin-modal-backdrop"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) setEditingUser('');
              }}
              role="presentation"
              onKeyDown={(event) => {
                if (event.key === 'Escape') setEditingUser('');
              }}
              tabIndex={-1}
            >
              <section
                className="user-admin-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="edit-user-roles-heading"
              >
                <h2 id="edit-user-roles-heading">Cập nhật vai trò</h2>
                <p>{users.find((user) => user.id === editingUser)?.email}</p>
                <fieldset className="user-admin-role-options">
                  <legend>Chọn vai trò</legend>
                  {roles.map((role) => (
                    <label key={role.key}>
                      <input
                        checked={roleDraft.includes(role.key)}
                        type="checkbox"
                        onChange={(event) =>
                          togglePermission(role.key, event.target.checked, roleDraft, setRoleDraft)
                        }
                      />
                      {role.name}
                    </label>
                  ))}
                </fieldset>
                <div className="user-admin-modal-actions">
                  <button
                    type="button"
                    className="user-admin-cancel"
                    onClick={() => setEditingUser('')}
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    disabled={busyUser === editingUser}
                    onClick={() => {
                      const user = users.find((item) => item.id === editingUser);
                      if (user) void saveUserRoles(user);
                    }}
                  >
                    {busyUser === editingUser ? 'Đang lưu…' : 'Lưu vai trò'}
                  </button>
                </div>
              </section>
            </div>
          )}
          {confirmingStatusUser && (
            <div
              className="user-admin-modal-backdrop"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) setConfirmingStatusUser(null);
              }}
              role="presentation"
              onKeyDown={(event) => {
                if (event.key === 'Escape') setConfirmingStatusUser(null);
              }}
              tabIndex={-1}
            >
              <section
                className="user-admin-modal user-admin-confirm-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="confirm-account-status-heading"
              >
                <h2 id="confirm-account-status-heading">
                  {confirmingStatusUser.status === 'ACTIVE'
                    ? 'Xác nhận khóa tài khoản'
                    : 'Xác nhận mở khóa tài khoản'}
                </h2>
                <p>
                  {confirmingStatusUser.status === 'ACTIVE'
                    ? `Tài khoản ${confirmingStatusUser.email} sẽ không thể đăng nhập cho đến khi được mở khóa.`
                    : `Tài khoản ${confirmingStatusUser.email} sẽ có thể đăng nhập sau khi được mở khóa.`}
                </p>
                <div className="user-admin-modal-actions">
                  <button
                    type="button"
                    className="user-admin-cancel"
                    onClick={() => setConfirmingStatusUser(null)}
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    className={confirmingStatusUser.status === 'ACTIVE' ? 'is-danger' : ''}
                    disabled={busyUser === confirmingStatusUser.id}
                    onClick={() => void changeUserStatus(confirmingStatusUser)}
                  >
                    {busyUser === confirmingStatusUser.id
                      ? 'Đang lưu…'
                      : confirmingStatusUser.status === 'ACTIVE'
                        ? 'Khóa tài khoản'
                        : 'Mở khóa tài khoản'}
                  </button>
                </div>
              </section>
            </div>
          )}
        </div>
      ) : activeTab === 'roles' ? (
        <div className="user-admin-panel user-admin-rbac-panel">
          {catalogError && (
            <p className="user-admin-error" role="alert">
              {catalogError}
            </p>
          )}
          {catalogLoading ? (
            <p className="user-admin-load" role="status">
              Đang tải danh mục vai trò và quyền…
            </p>
          ) : !catalogError ? (
            <>
              <section className="user-admin-rbac-card" aria-label="Ma trận quyền hệ thống">
                <div className="user-admin-rbac-table-wrap">
                  <table className="user-admin-rbac-table">
                    <thead>
                      <tr>
                        <th scope="col">Quyền hệ thống</th>
                        {matrixRoles.map((role) => (
                          <th key={role.key} scope="col">
                            {role.key}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {permissions.map((permission) => (
                        <tr key={permission.key}>
                          <th scope="row">
                            <strong>{permission.key}</strong>
                            <small>{permission.name}</small>
                          </th>
                          {matrixRoles.map((role) => {
                            const granted = role.permissions.includes(permission.key);
                            return (
                              <td key={role.key}>
                                <span
                                  className={granted ? 'is-granted' : 'is-not-granted'}
                                  aria-label={granted ? 'Được cấp' : 'Chưa được cấp'}
                                >
                                  {granted ? '✓' : '—'}
                                </span>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
              <aside className="user-admin-rbac-legend">
                <span>Dấu ✓: được cấp quyền</span>
                <span aria-hidden="true">·</span>
                <span>Dấu —: không được cấp quyền</span>
                <span aria-hidden="true">·</span>
                <span>Mặc định từ chối nếu chưa được cấp quyền.</span>
              </aside>
              <details className="user-admin-manage-details">
                <summary>Quản lý vai trò và quyền</summary>
                <div className="user-admin-catalog-editor">
                  <section className="user-admin-section" aria-labelledby="roles-heading">
                    <div className="user-admin-section-heading">
                      <div>
                        <h2 id="roles-heading">Vai trò và quyền được cấp</h2>
                        <p>Chọn vai trò để cập nhật mô tả và quyền truy cập.</p>
                      </div>
                      <label className="user-admin-role-select">
                        Vai trò
                        <select
                          value={selectedRole?.key ?? ''}
                          onChange={(event) => setSelectedRoleKey(event.target.value)}
                        >
                          {roles.map((role) => (
                            <option key={role.key} value={role.key}>
                              {role.name} ({role.key})
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    {selectedRole && (
                      <form className="user-admin-role-editor" onSubmit={saveRole}>
                        <div className="user-admin-form">
                          <label>
                            Mã vai trò
                            <input disabled value={selectedRole.key} />
                          </label>
                          <label>
                            Tên vai trò
                            <input
                              maxLength={100}
                              required
                              value={roleName}
                              onChange={(event) => setRoleName(event.target.value)}
                            />
                          </label>
                          <label className="user-admin-wide-field">
                            Mô tả
                            <textarea
                              maxLength={500}
                              rows={2}
                              value={roleDescription}
                              onChange={(event) => setRoleDescription(event.target.value)}
                            />
                          </label>
                        </div>
                        <fieldset className="user-admin-permission-grid">
                          <legend>Quyền truy cập</legend>
                          {permissions.map((permission) => (
                            <label key={permission.key}>
                              <input
                                checked={rolePermissionDraft.includes(permission.key)}
                                disabled={selectedRole.key === 'ADMIN'}
                                type="checkbox"
                                onChange={(event) =>
                                  togglePermission(
                                    permission.key,
                                    event.target.checked,
                                    rolePermissionDraft,
                                    setRolePermissionDraft,
                                  )
                                }
                              />
                              <span>
                                <strong>{permission.name}</strong>
                                <small>{permission.key}</small>
                              </span>
                            </label>
                          ))}
                        </fieldset>
                        {selectedRole.key === 'ADMIN' && (
                          <p className="user-admin-hint">
                            Quyền của vai trò quản trị hệ thống được bảo vệ và không thể thay đổi.
                          </p>
                        )}
                        <div className="user-admin-actions">
                          <button type="submit" disabled={savingRole}>
                            {savingRole ? 'Đang lưu…' : 'Lưu vai trò'}
                          </button>
                          {!selectedRole.builtIn && (
                            <button
                              className="is-danger"
                              type="button"
                              onClick={() => void removeRole(selectedRole)}
                            >
                              Xóa vai trò
                            </button>
                          )}
                        </div>
                      </form>
                    )}
                  </section>

                  <section className="user-admin-section" aria-labelledby="new-role-heading">
                    <h2 id="new-role-heading">Tạo vai trò</h2>
                    <form className="user-admin-form" onSubmit={submitCreateRole}>
                      <label>
                        Mã vai trò
                        <input
                          maxLength={40}
                          pattern="[A-Z][A-Z0-9_]{1,39}"
                          placeholder="VD: CONTENT_REVIEWER"
                          required
                          value={newRole.key}
                          onChange={(event) =>
                            setNewRole((role) => ({
                              ...role,
                              key: event.target.value.toUpperCase(),
                            }))
                          }
                        />
                      </label>
                      <label>
                        Tên vai trò
                        <input
                          maxLength={100}
                          required
                          value={newRole.name}
                          onChange={(event) =>
                            setNewRole((role) => ({ ...role, name: event.target.value }))
                          }
                        />
                      </label>
                      <label className="user-admin-wide-field">
                        Mô tả
                        <textarea
                          maxLength={500}
                          rows={2}
                          value={newRole.description}
                          onChange={(event) =>
                            setNewRole((role) => ({ ...role, description: event.target.value }))
                          }
                        />
                      </label>
                      <fieldset className="user-admin-permission-grid user-admin-wide-field">
                        <legend>Quyền khởi tạo</legend>
                        {permissions.map((permission) => (
                          <label key={permission.key}>
                            <input
                              checked={newRolePermissions.includes(permission.key)}
                              type="checkbox"
                              onChange={(event) =>
                                togglePermission(
                                  permission.key,
                                  event.target.checked,
                                  newRolePermissions,
                                  setNewRolePermissions,
                                )
                              }
                            />
                            {permission.name}
                          </label>
                        ))}
                      </fieldset>
                      <button type="submit" disabled={creatingRole}>
                        {creatingRole ? 'Đang tạo…' : 'Tạo vai trò'}
                      </button>
                    </form>
                  </section>

                  <section className="user-admin-section" aria-labelledby="permissions-heading">
                    <div className="user-admin-section-heading">
                      <div>
                        <h2 id="permissions-heading">Danh mục quyền</h2>
                        <p>Quyền hệ thống được bảo vệ; quyền đang gán không thể xóa.</p>
                      </div>
                      <label className="user-admin-role-select">
                        Quyền
                        <select
                          value={selectedPermission?.key ?? ''}
                          onChange={(event) => setSelectedPermissionKey(event.target.value)}
                        >
                          {permissions.map((permission) => (
                            <option key={permission.key} value={permission.key}>
                              {permission.name} ({permission.key})
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    {selectedPermission && (
                      <form className="user-admin-form" onSubmit={savePermission}>
                        <label>
                          Mã quyền
                          <input disabled value={selectedPermission.key} />
                        </label>
                        <label>
                          Tên quyền
                          <input
                            disabled={selectedPermission.builtIn}
                            maxLength={100}
                            required
                            value={permissionName}
                            onChange={(event) => setPermissionName(event.target.value)}
                          />
                        </label>
                        <label className="user-admin-wide-field">
                          Mô tả
                          <textarea
                            disabled={selectedPermission.builtIn}
                            maxLength={500}
                            rows={2}
                            value={permissionDescription}
                            onChange={(event) => setPermissionDescription(event.target.value)}
                          />
                        </label>
                        <div className="user-admin-actions user-admin-wide-field">
                          <button
                            type="submit"
                            disabled={savingPermission || selectedPermission.builtIn}
                          >
                            {savingPermission ? 'Đang lưu…' : 'Lưu quyền'}
                          </button>
                          {!selectedPermission.builtIn && (
                            <button
                              className="is-danger"
                              type="button"
                              onClick={() => void removePermission(selectedPermission)}
                            >
                              Xóa quyền
                            </button>
                          )}
                        </div>
                      </form>
                    )}
                    <h3 className="user-admin-subheading">Thêm quyền</h3>
                    <form className="user-admin-form" onSubmit={submitCreatePermission}>
                      <label>
                        Mã quyền
                        <input
                          maxLength={80}
                          pattern="[A-Z][A-Z0-9_.:-]{1,79}"
                          placeholder="VD: REPORT_EXPORT"
                          required
                          value={newPermission.key}
                          onChange={(event) =>
                            setNewPermission((permission) => ({
                              ...permission,
                              key: event.target.value.toUpperCase(),
                            }))
                          }
                        />
                      </label>
                      <label>
                        Tên quyền
                        <input
                          maxLength={100}
                          required
                          value={newPermission.name}
                          onChange={(event) =>
                            setNewPermission((permission) => ({
                              ...permission,
                              name: event.target.value,
                            }))
                          }
                        />
                      </label>
                      <label className="user-admin-wide-field">
                        Mô tả
                        <textarea
                          maxLength={500}
                          rows={2}
                          value={newPermission.description}
                          onChange={(event) =>
                            setNewPermission((permission) => ({
                              ...permission,
                              description: event.target.value,
                            }))
                          }
                        />
                      </label>
                      <button type="submit" disabled={savingPermission}>
                        {savingPermission ? 'Đang tạo…' : 'Tạo quyền'}
                      </button>
                    </form>
                  </section>
                </div>
              </details>
            </>
          ) : null}
        </div>
      ) : (
        <div className="user-admin-panel user-admin-audit-panel">
          <form className="user-admin-audit-filters" onSubmit={submitAuditSearch}>
            <label>
              <span>Hành động</span>
              <select
                aria-label="Lọc theo hành động"
                value={auditSearchText.action}
                onChange={(event) =>
                  setAuditSearchText((filters) => ({ ...filters, action: event.target.value }))
                }
              >
                <option value="">Tất cả hành động</option>
                <option value="USER_CREATED">Tạo tài khoản</option>
                <option value="USER_STATUS_CHANGED">Thay đổi trạng thái tài khoản</option>
                <option value="USER_ROLES_CHANGED">Cập nhật vai trò người dùng</option>
                <option value="ROLE_CREATED">Tạo vai trò</option>
                <option value="ROLE_UPDATED">Cập nhật vai trò</option>
                <option value="ROLE_DELETED">Xóa vai trò</option>
                <option value="ROLE_PERMISSIONS_CHANGED">Cập nhật quyền vai trò</option>
                <option value="PERMISSION_CREATED">Tạo quyền</option>
                <option value="PERMISSION_UPDATED">Cập nhật quyền</option>
                <option value="PERMISSION_DELETED">Xóa quyền</option>
              </select>
            </label>
            <label>
              <span>Mã đối tượng</span>
              <input
                aria-label="Lọc theo mã đối tượng"
                value={auditSearchText.targetId}
                onChange={(event) =>
                  setAuditSearchText((filters) => ({
                    ...filters,
                    targetId: event.target.value,
                  }))
                }
                placeholder="Nhập mã đối tượng"
              />
            </label>
            <button type="submit">Lọc</button>
          </form>

          <section className="user-admin-audit-card" aria-labelledby="audit-heading">
            <div className="user-admin-audit-card-heading">
              <h2 id="audit-heading">Lịch sử thao tác quản trị</h2>
              <span>{auditData?.total ?? 0} bản ghi</span>
            </div>
            {auditError && (
              <p className="user-admin-error" role="alert">
                {auditError}
              </p>
            )}
            {auditLoading ? (
              <p className="user-admin-load" role="status">
                Đang tải nhật ký kiểm toán…
              </p>
            ) : auditError ? null : auditLogs.length === 0 ? (
              <p className="user-admin-empty">Không có bản ghi kiểm toán phù hợp.</p>
            ) : (
              <>
                <div className="user-admin-audit-table-wrap">
                  <table className="user-admin-audit-table">
                    <thead>
                      <tr>
                        <th scope="col">Thời điểm (+07:00)</th>
                        <th scope="col">Admin ID</th>
                        <th scope="col">Hành động</th>
                        <th scope="col">Target ID</th>
                      </tr>
                    </thead>
                    <tbody>
                      {auditLogs.map((log) => (
                        <tr key={log.id}>
                          <td>{formatAdminDateTime(log.createdAt)}</td>
                          <td className="user-admin-audit-id" title={log.actorUserId}>
                            {log.actorUserId}
                          </td>
                          <td>
                            <span
                              className={`user-admin-audit-action ${
                                log.action.includes('STATUS') || log.action.includes('DELETED')
                                  ? 'is-warning'
                                  : 'is-info'
                              }`}
                            >
                              {auditActionLabel(log.action)}
                            </span>
                            <small className="user-admin-audit-code">{log.action}</small>
                          </td>
                          <td>
                            <strong>{log.targetType}</strong>
                            <span className="user-admin-audit-id">{log.targetId || '—'}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="user-admin-audit-mobile-cards">
                  {auditLogs.map((log) => (
                    <article key={log.id}>
                      <strong>{auditActionLabel(log.action)}</strong>
                      <span>{formatAdminDateTime(log.createdAt)}</span>
                      <dl>
                        <div>
                          <dt>Admin ID</dt>
                          <dd>{log.actorUserId}</dd>
                        </div>
                        <div>
                          <dt>Đối tượng</dt>
                          <dd>
                            {log.targetType} · {log.targetId || '—'}
                          </dd>
                        </div>
                      </dl>
                    </article>
                  ))}
                </div>
                <div className="user-admin-pagination">
                  <span>
                    Hiển thị {Math.min(auditPage * auditPageSize + 1, auditData?.total ?? 0)}–
                    {Math.min((auditPage + 1) * auditPageSize, auditData?.total ?? 0)} trong tổng số{' '}
                    {auditData?.total ?? 0} bản ghi
                  </span>
                  <div>
                    <button
                      type="button"
                      disabled={auditPage === 0 || auditLoading}
                      onClick={() => setAuditPage((current) => Math.max(0, current - 1))}
                    >
                      ‹
                    </button>
                    <span className="user-admin-page-number">{auditPage + 1}</span>
                    <button
                      type="button"
                      disabled={auditPage >= auditLastPage || auditLoading}
                      onClick={() =>
                        setAuditPage((current) => Math.min(auditLastPage, current + 1))
                      }
                    >
                      ›
                    </button>
                  </div>
                </div>
              </>
            )}
          </section>
          <aside className="user-admin-audit-privacy">
            <strong>Phạm vi kiểm toán tối thiểu</strong>
            <p>
              Chỉ gồm Actor, hành động, Target ID và thay đổi tài khoản/quyền. Không hiển thị dữ
              liệu y tế hay nội dung hội thoại cá nhân.
            </p>
          </aside>
        </div>
      )}
    </section>
  );
}
