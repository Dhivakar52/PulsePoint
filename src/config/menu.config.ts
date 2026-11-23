import {
  LayoutDashboard,
  Bell,
  PlusCircle,
  FileText,
  CheckSquare,
  Settings,
  Users,
  IdCard,
} from 'lucide-react';
import type { ElementType } from 'react';
import { type UserRole, ROLE_PAGES } from '../dataTypes/roles';

export interface SubMenuItem {
  title: string;
  url: string;
  icon: ElementType;
  badge?: string;
  roles?: UserRole[];
}

export interface MenuItem {
  title: string;
  url: string;
  icon: ElementType;
  badge?: string;
  roles?: UserRole[];
  roleIds?: number[];
  items?: SubMenuItem[];
}

// Prototype aligned navigation structure
export const menuConfig: MenuItem[] = [
  { title: 'Dashboard', url: '/home', icon: LayoutDashboard },
  { title: 'Notification', url: '/notifications', icon: Bell },
  { title: 'Create Request', url: '/create-request', icon: PlusCircle },
  { title: 'My Request', url: '/my-request', icon: FileText },
  { title: 'Approval List', url: '/approvals', icon: CheckSquare },
  {
    title: 'Settings',
    url: '/admin-setting',
    icon: Settings,
    roles: ['admin'],
    roleIds: [1],
    items: [
      { title: 'Group & Users', url: '/admin-setting/role-list', icon: Users, roles: ['admin'] },
      { title: 'Profile Card', url: '/profile-card', icon: IdCard },
    ],
  },
];

// Helper to determine allowed roles for a given page label
export const getAllowedRoles = (pageLabel: string): UserRole[] => {
  const matches = Object.entries(ROLE_PAGES)
    .filter(([, pages]) => pages.includes(pageLabel))
    .map(([role]) => role as UserRole);

  if (matches.length === 0) {
    return Object.keys(ROLE_PAGES) as UserRole[];
  }
  return matches;
};

// Role-filtered menu items for the current active role and roleId
export const getFilteredMenu = (
  userRole: UserRole | null,
  roleId?: number | null
): MenuItem[] => {
  if (!userRole) return [];
  const allowedPages = ROLE_PAGES[userRole] || [];
  return menuConfig.filter((item) => {
    // Specifically restrict Settings: only visible when roleId === 1 (Admin)
    if (item.title === 'Settings' || item.url === '/admin-setting') {
      if (roleId == null || Number(roleId) !== 1) {
        return false;
      }
    }

    // RoleID restriction if item defines roleIds
    if (item.roleIds && item.roleIds.length > 0) {
      if (roleId == null || !item.roleIds.map(Number).includes(Number(roleId))) {
        return false;
      }
    }

    if (item.roles && !item.roles.includes(userRole)) {
      return false;
    }
    return allowedPages.includes(item.title);
  });
};

// Checks if a menu item URL matches current route
export const isMenuItemActive = (currentPath: string, itemUrl: string): boolean => {
  if (itemUrl === '/home' || itemUrl === '/dashboard') {
    return currentPath === '/home' || currentPath === '/dashboard';
  }
  return currentPath.startsWith(itemUrl);
};
