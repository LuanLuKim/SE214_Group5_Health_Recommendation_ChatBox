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
];

export function backOfficeNavigationGroups(roles: readonly string[]): BackOfficeNavigationGroup[] {
  const groups: BackOfficeNavigationGroup[] = [];

  if (roles.includes('ADMIN')) {
    groups.push({ role: 'ADMIN', label: 'Quản trị', items: adminNavigation });
  }
  if (roles.includes('CONTENT_EXPERT')) {
    groups.push({ role: 'CONTENT_EXPERT', label: 'Chuyên gia', items: expertNavigation });
  }

  return groups;
}
