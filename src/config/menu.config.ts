import {
  Barcode,
  Gauge,
  List,
  ListChecks,
  Mail,
  Search,
  Settings,
  SquareChartGantt,
  Ticket,
  UserPlus,
  Users,
} from 'lucide-react';
import type { ElementType } from 'react';
import { type UserRole, ROLE_PAGES } from '../dataTypes/roles';

export interface SubMenuItem {
  title: string;
  url: string;
  icon: ElementType;
  roles?: UserRole[];
}

export interface MenuSection {
  title: string;
  icon: ElementType;
  roles?: UserRole[];
  items: SubMenuItem[];
}

export const menuConfig: MenuSection[] = [
  {
    title: 'Survey',
    icon: SquareChartGantt,
    items: [
      { title: 'Dashboard', url: '/dashboard', icon: Gauge },
      { title: 'Inbox', url: '/inbox', icon: Mail },
      { title: 'Invite', url: '/invite', icon: Users },
      { title: 'Ticket', url: '/ticket', icon: Ticket },
      { title: 'Redemption', url: '/redemption', icon: Barcode },
      { title: 'Survey Response', url: '/survey-response', icon: List },
      { title: 'SearchPatient', url: '/search-patient', icon: Search },
    ],
  },
  {
    title: 'Settings',
    icon: Settings,
    items: [
      { title: 'Users', url: '/users', icon: UserPlus },
      { title: 'Survey Configuration', url: '/survey-configuration', icon: ListChecks },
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

// Role-filtered menu sections for the current active role
export const getFilteredMenu = (userRole: UserRole | null): MenuSection[] => {
  if (!userRole) return [];
  const allowedPages = ROLE_PAGES[userRole] || [];

  return menuConfig
    .filter((section) => {
      if (section.roles && !section.roles.includes(userRole)) {
        return false;
      }
      return allowedPages.includes(section.title);
    })
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => {
        if (item.roles && !item.roles.includes(userRole)) {
          return false;
        }
        return allowedPages.includes(item.title);
      }),
    }))
    .filter((section) => section.items.length > 0);
};

// Checks if a menu item URL matches the current route
export const isMenuItemActive = (currentPath: string, itemUrl: string): boolean => {
  const normalizedPath = currentPath.length > 1 ? currentPath.replace(/\/+$/, '') : currentPath;
  const normalizedUrl = itemUrl.length > 1 ? itemUrl.replace(/\/+$/, '') : itemUrl;

  return (
    normalizedPath === normalizedUrl ||
    normalizedPath.startsWith(`${normalizedUrl}/`)
  );
};
