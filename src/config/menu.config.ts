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
import {
  PULSEPOINT_ROLE_IDS,
  type UserRole,
  ROLE_PAGES,
} from '../dataTypes/roles';
import type {
  PulsePointModuleDto,
  PulsePointScreenDto,
} from '../services/servicesApi';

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

const MENU_ITEMS_BY_URL = new Map<string, SubMenuItem>(
  menuConfig.flatMap((section) => section.items.map((item) => [item.url, item]))
);

const MODULE_ROUTE_URLS = Array.from(MENU_ITEMS_BY_URL.keys());

const normalizeScreenToken = (value?: string | null): string =>
  String(value ?? '')
    .replace(/^"+|"+$/g, '')
    .trim()
    .toLowerCase();

const MVC_ACTION_TO_URL: Record<string, string> = {
  dashboard: '/dashboard',
  notification: '/inbox',
  inbox: '/inbox',
  admininvite: '/invite',
  invite: '/invite',
  surveyticket: '/ticket',
  ticket: '/ticket',
  canteen: '/redemption',
  redemption: '/redemption',
  surveyresponselist: '/survey-response',
  surveyresponse: '/survey-response',
  'survey response': '/survey-response',
  searchpatient: '/search-patient',
  'search patient': '/search-patient',
  users: '/users',
  user: '/users',
  surveyconfiguration: '/survey-configuration',
  'survey configuration': '/survey-configuration',
};

/**
 * Resolves an MVC `ScreenDto` from `/User/FetchRoleInfo` (`ScreenPath` = `"Action,Controller"`)
 * into its corresponding React route URL.
 */
export const resolveMvcScreenUrl = (
  screen: PulsePointScreenDto,
  moduleName?: string
): string | null => {
  const rawPath = String(screen.ScreenPath ?? '').replace(/^"+|"+$/g, '').trim();
  const pathParts = rawPath.split(',').map((part) => normalizeScreenToken(part));
  const actionToken = pathParts[0] || '';
  const controllerToken = pathParts[1] || '';
  const screenNameToken = normalizeScreenToken(screen.ScreenName);
  const shortNameToken = normalizeScreenToken(screen.ScreenShortName);
  const moduleToken = normalizeScreenToken(moduleName);

  // MVC SurveyController.Survey (`ScreenPath` = "Survey,Survey") is Survey Configuration
  if (
    actionToken === 'survey' &&
    (controllerToken === 'survey' ||
      moduleToken === 'settings' ||
      shortNameToken.includes('survey'))
  ) {
    return '/survey-configuration';
  }

  for (const token of [actionToken, screenNameToken, shortNameToken]) {
    if (!token) continue;
    if (MVC_ACTION_TO_URL[token]) {
      return MVC_ACTION_TO_URL[token];
    }
    const compact = token.replace(/[\s_-]+/g, '');
    if (MVC_ACTION_TO_URL[compact]) {
      return MVC_ACTION_TO_URL[compact];
    }
  }

  return null;
};

/**
 * Builds the sidebar menu strictly from the backend `loginDto.Module` array (matching
 * `_Layout.cshtml`), falling back to static `menuConfig` only when `modules` is absent.
 */
export const buildMenuFromModules = (
  modules: PulsePointModuleDto[] | null | undefined,
  userRole: UserRole | null
): MenuSection[] => {
  if (Array.isArray(modules) && modules.length > 0) {
    const sections: MenuSection[] = [];

    for (const mod of modules) {
      const moduleName = String(mod.ModuleName ?? '').replace(/^"+|"+$/g, '').trim();
      const screens = Array.isArray(mod.Screens) ? mod.Screens : [];
      if (screens.length === 0) continue;

      const matchedSection = menuConfig.find(
        (s) => s.title.toLowerCase() === moduleName.toLowerCase()
      );
      const sectionIcon = matchedSection?.icon ?? SquareChartGantt;

      const items: SubMenuItem[] = [];
      const seenUrls = new Set<string>();

      for (const screen of screens) {
        const url = resolveMvcScreenUrl(screen, moduleName);
        if (!url || seenUrls.has(url)) continue;
        seenUrls.add(url);

        const templateItem = MENU_ITEMS_BY_URL.get(url);
        const shortName = String(screen.ScreenShortName ?? '')
          .replace(/^"+|"+$/g, '')
          .trim();

        items.push({
          title: shortName || templateItem?.title || url.replace('/', ''),
          url,
          icon: templateItem?.icon ?? SquareChartGantt,
        });
      }

      if (items.length > 0) {
        sections.push({
          title: moduleName || matchedSection?.title || 'Module',
          icon: sectionIcon,
          items,
        });
      }
    }

    return sections;
  }

  return getFilteredMenu(userRole);
};

export const getAllowedScreenUrls = (
  modules: PulsePointModuleDto[] | null | undefined,
  userRole: UserRole | null
): string[] => {
  const sections = buildMenuFromModules(modules, userRole);
  return sections.flatMap((section) => section.items.map((item) => item.url));
};

/**
 * Checks whether a requested route is permitted by the user's backend `Module.Screens` list.
 * Non-module utility routes (`/profile`, `/notifications`, etc.) remain accessible.
 */
export const isRouteAllowedForSession = (
  pathname: string,
  modules: PulsePointModuleDto[] | null | undefined,
  userRole: UserRole | null
): boolean => {
  const isModuleRoute = MODULE_ROUTE_URLS.some((url) => isMenuItemActive(pathname, url));
  if (!isModuleRoute) {
    return true;
  }

  const allowedUrls = getAllowedScreenUrls(modules, userRole);
  return allowedUrls.some((url) => isMenuItemActive(pathname, url));
};

/**
 * Resolves the post-login / fallback landing route matching `HomeController.Login`:
 * - GroupAdmin (1), BusinessAdmin (2), PresidentOffice (5) -> `/dashboard`
 * - OPRegistrationUser (3) -> `/ticket`
 * - CanteenStaff (4) (when TenantID != 2) -> `/redemption`
 */
export const getDefaultRouteForSession = (
  roleId: number | null | undefined,
  tenantId: number | null | undefined,
  modules: PulsePointModuleDto[] | null | undefined,
  userRole: UserRole | null
): string => {
  let preferred = '/dashboard';
  if (roleId === PULSEPOINT_ROLE_IDS.OP_REGISTRATION_USER) {
    preferred = '/ticket';
  } else if (roleId === PULSEPOINT_ROLE_IDS.CANTEEN_STAFF && tenantId !== 2) {
    preferred = '/redemption';
  } else if (
    roleId === PULSEPOINT_ROLE_IDS.GROUP_ADMIN ||
    roleId === PULSEPOINT_ROLE_IDS.BUSINESS_ADMIN ||
    roleId === PULSEPOINT_ROLE_IDS.PRESIDENT_OFFICE
  ) {
    preferred = '/dashboard';
  }

  const allowedUrls = getAllowedScreenUrls(modules, userRole);
  if (allowedUrls.length === 0) {
    return preferred;
  }

  if (allowedUrls.includes(preferred)) {
    return preferred;
  }

  return allowedUrls[0];
};
