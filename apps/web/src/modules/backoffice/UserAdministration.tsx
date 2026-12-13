import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  createAdminPermission,
  createAdminRole,
  createAdminUser,
  deleteAdminPermission,
  deleteAdminRole,
  getAdminPermissions,
  getAdminRoles,
  getAdminUsers,
  setAdminRolePermissions,
  setAdminUserRoles,
  setAdminUserStatus,
  updateAdminPermission,
  updateAdminRole,
  type AdminPermission,
  type AdminRole,
  type AdminUser,
  type ApiPage,
} from '../../lib/api';
import { adminErrorMessage, formatAdminDateTime } from './user-admin-format';
import './user-admin.css';

const pageSize = 20;

function message(error: unknown, fallback: string) {
  return adminErrorMessage(error, fallback);
}

function updateUser(items: AdminUser[], updated: AdminUser) {
  return items.map((item) => (item.id === updated.id ? updated : item));
}

export default function UserAdministration() {
  const [activeTab, setActiveTab] = useState<'users' | 'roles'>('users');
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [pageData, setPageData] = useState<ApiPage<AdminUser> | null>(null);
  const [page, setPage] = useState(0);
  const [searchText, setSearchText] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [userLoading, setUserLoading] = useState(true);
  const [userError, setUserError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [reloadUsers, setReloadUsers] = useState(0);
  const [roles, setRoles] = useState<AdminRole[]>([]);
  const [permissions, setPermissions] = useState<AdminPermission[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState('');
  const [busyUser, setBusyUser] = useState('');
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
      await createAdminUser(createUserForm);
      setCreateUserForm({ email: '', displayName: '', password: '' });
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
      setPermissions((current) =>
        current.map((item) => (item.key === data.key ? data : item)),
      );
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

  return (
    <section className="user-admin" aria-label="Quản trị người dùng và phân quyền">
      <div className="user-admin-tabs" role="tablist" aria-label="Nội dung quản trị">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'users'}
          onClick={() => setActiveTab('users')}
        >
          Người dùng
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'roles'}
          onClick={() => setActiveTab('roles')}
        >
          Vai trò &amp; quyền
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
        <div className="user-admin-panel">
          <section className="user-admin-section" aria-labelledby="create-user-heading">
            <h2 id="create-user-heading">Tạo tài khoản</h2>
            <form className="user-admin-form user-admin-create-form" onSubmit={submitCreateUser}>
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
              <label>
                Email
                <input
                  autoComplete="email"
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
              <button type="submit" disabled={creatingUser}>
                {creatingUser ? 'Đang tạo…' : 'Tạo người dùng'}
              </button>
            </form>
          </section>

          <section className="user-admin-section" aria-labelledby="users-heading">
            <div className="user-admin-section-heading">
              <div>
                <h2 id="users-heading">Danh sách người dùng</h2>
                <p>{pageData ? `${pageData.total} tài khoản` : 'Tìm kiếm và quản lý tài khoản'}</p>
              </div>
            </div>
            <form className="user-admin-filters" onSubmit={submitSearch}>
              <label>
                Tìm kiếm
                <input
                  placeholder="Tên hoặc email"
                  value={searchText}
                  onChange={(event) => setSearchText(event.target.value)}
                />
              </label>
              <label>
                Trạng thái
                <select
                  value={statusFilter}
                  onChange={(event) => {
                    setStatusFilter(event.target.value);
                    setPage(0);
                  }}
                >
                  <option value="">Tất cả</option>
                  <option value="ACTIVE">Đang hoạt động</option>
                  <option value="LOCKED">Đã khóa</option>
                </select>
              </label>
              <label>
                Vai trò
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
              <button type="submit">Tìm kiếm</button>
            </form>

            {userLoading ? (
              <p className="user-admin-load" role="status">
                Đang tải danh sách người dùng…
              </p>
            ) : userError ? null : users.length === 0 ? (
              <p className="user-admin-empty">Không tìm thấy người dùng phù hợp.</p>
            ) : (
              <>
                <div className="user-admin-table-wrap">
                  <table className="user-admin-table">
                    <thead>
                      <tr>
                        <th scope="col">Người dùng</th>
                        <th scope="col">Vai trò</th>
                        <th scope="col">Trạng thái</th>
                        <th scope="col">Ngày tạo</th>
                        <th scope="col">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {users.map((user) => (
                        <tr key={user.id}>
                          <td>
                            <strong>{user.displayName}</strong>
                            <span>{user.email}</span>
                          </td>
                          <td>
                            <div className="user-admin-badges">
                              {user.roles.length
                                ? user.roles.map((userRole) => (
                                    <span key={userRole}>{userRole}</span>
                                  ))
                                : '—'}
                            </div>
                            {editingUser === user.id && roles.length > 0 && (
                              <fieldset className="user-admin-role-options">
                                <legend>Chọn vai trò</legend>
                                {roles.map((role) => (
                                  <label key={role.key}>
                                    <input
                                      checked={roleDraft.includes(role.key)}
                                      type="checkbox"
                                      onChange={(event) =>
                                        togglePermission(
                                          role.key,
                                          event.target.checked,
                                          roleDraft,
                                          setRoleDraft,
                                        )
                                      }
                                    />
                                    {role.name}
                                  </label>
                                ))}
                                <button
                                  type="button"
                                  disabled={busyUser === user.id}
                                  onClick={() => void saveUserRoles(user)}
                                >
                                  Lưu vai trò
                                </button>
                              </fieldset>
                            )}
                          </td>
                          <td>
                            <span
                              className={`user-admin-status ${user.status === 'ACTIVE' ? 'is-active' : 'is-locked'}`}
                            >
                              {user.status === 'ACTIVE' ? 'Hoạt động' : 'Đã khóa'}
                            </span>
                          </td>
                          <td>{formatAdminDateTime(user.createdAt)}</td>
                          <td>
                            <div className="user-admin-actions">
                              <button
                                type="button"
                                disabled={busyUser === user.id}
                                onClick={() => {
                                  clearFeedback();
                                  setEditingUser((current) =>
                                    current === user.id ? '' : user.id,
                                  );
                                  setRoleDraft(user.roles);
                                }}
                              >
                                {editingUser === user.id ? 'Đóng' : 'Vai trò'}
                              </button>
                              <button
                                className={user.status === 'ACTIVE' ? 'is-danger' : ''}
                                type="button"
                                disabled={busyUser === user.id}
                                onClick={() => void changeUserStatus(user)}
                              >
                                {busyUser === user.id
                                  ? 'Đang lưu…'
                                  : user.status === 'ACTIVE'
                                    ? 'Khóa'
                                    : 'Mở khóa'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="user-admin-pagination">
                  <span>
                    Trang {page + 1} / {Math.max(1, lastPage + 1)}
                  </span>
                  <div>
                    <button
                      type="button"
                      disabled={page === 0 || userLoading}
                      onClick={() => setPage((current) => Math.max(0, current - 1))}
                    >
                      Trước
                    </button>
                    <button
                      type="button"
                      disabled={page >= lastPage || userLoading}
                      onClick={() => setPage((current) => Math.min(lastPage, current + 1))}
                    >
                      Sau
                    </button>
                  </div>
                </div>
              </>
            )}
          </section>
        </div>
      ) : (
        <div className="user-admin-panel">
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
                        setNewRole((role) => ({ ...role, key: event.target.value.toUpperCase() }))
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
                      <button type="submit" disabled={savingPermission || selectedPermission.builtIn}>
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
            </>
          ) : null}
        </div>
      )}
    </section>
  );
}
