import type { View } from '../../routes';

type BackOfficeRole = 'ADMIN' | 'CONTENT_EXPERT';

type NavigationItem = {
  label: string;
  href: string;
  view: View;
  icon: string;
};

export type BackOfficeNavigationGroup = {
  role: BackOfficeRole;
  label: string;
  items: NavigationItem[];
};

export type BackOfficeNavigation = {
  overview: NavigationItem | null;
  groups: BackOfficeNavigationGroup[];
};

const adminNavigation: NavigationItem[] = [
  { label: 'Tổng quan', href: '#admin', view: 'admin', icon: '⌂' },
  { label: 'Quản lý người dùng', href: '#admin/users', view: 'admin-users', icon: '♙' },
  { label: 'Thống kê hệ thống', href: '#admin/statistics', view: 'admin-statistics', icon: '▥' },
  { label: 'Nhật ký kiểm toán', href: '#admin/audit', view: 'admin-audit', icon: '▤' },
];

const expertNavigation: NavigationItem[] = [
  { label: 'Tổng quan', href: '#expert', view: 'expert', icon: '⌂' },
  { label: 'Bài viết & mẫu kế hoạch', href: '#expert/content', view: 'expert-content', icon: '▤' },
  { label: 'Quy tắc cảnh báo', href: '#expert/rules', view: 'expert-rules', icon: '♡' },
  { label: 'Quản trị nội dung', href: '#expert/review', view: 'expert-review', icon: '✓' },
];

export function backOfficeNavigation(roles: readonly string[]): BackOfficeNavigation {
  const hasAdminRole = roles.includes('ADMIN');
  const hasExpertRole = roles.includes('CONTENT_EXPERT');
  if (hasAdminRole && hasExpertRole) {
    return {
      overview: adminNavigation[0] ?? null,
      groups: [
        { role: 'ADMIN', label: 'Quản trị', items: adminNavigation.slice(1) },
        { role: 'CONTENT_EXPERT', label: 'Chuyên gia', items: expertNavigation.slice(1) },
      ],
    };
  }

  const groups: BackOfficeNavigationGroup[] = [];

  if (hasAdminRole) {
    groups.push({ role: 'ADMIN', label: 'Quản trị', items: adminNavigation });
  }
  if (hasExpertRole) {
    groups.push({ role: 'CONTENT_EXPERT', label: 'Chuyên gia', items: expertNavigation });
  }

  return { overview: null, groups };
}

/** Only show destinations the signed-in role can actually open. */
export function workspaceLinks(roles: readonly string[], role: BackOfficeRole) {
  const group = backOfficeNavigation(roles).groups.find((item) => item.role === role);
  return group?.items.filter((item) => item.view !== 'admin' && item.view !== 'expert') ?? [];
}
