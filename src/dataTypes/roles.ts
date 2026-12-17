export const USER_ROLES = {
  USER: 'user',
  APPROVER: 'approver',
  ADMIN: 'admin',
} as const;

export type UserRole = typeof USER_ROLES[keyof typeof USER_ROLES];

/**
 * Backend RoleID values matching `PulsePoint.Framework.Enumerations.RoleEnum`.
 */
export const PULSEPOINT_ROLE_IDS = {
  GROUP_ADMIN: 1,
  BUSINESS_ADMIN: 2,
  OP_REGISTRATION_USER: 3,
  CANTEEN_STAFF: 4,
  PRESIDENT_OFFICE: 5,
} as const;

const COMMON_ALLOWED_PAGES: string[] = [
  'Survey',
  'Dashboard',
  'Inbox',
  'Invite',
  'Ticket',
  'Redemption',
  'Survey Response',
  'SearchPatient',
  'Settings',
  'Users',
  'Survey Configuration',
  'Home',
  'Notifications',
  'Create Request',
  'My Request',
  'Profile Card',
];

export const ROLE_PAGES: Record<UserRole, string[]> = {
  user: [...COMMON_ALLOWED_PAGES],
  approver: [...COMMON_ALLOWED_PAGES],
  admin: [...COMMON_ALLOWED_PAGES],
};

// Safe migration and mapping helper to support user, approver, and admin
export const normalizeRole = (role?: string | null): UserRole => {
  if (!role) return USER_ROLES.USER;
  const lower = role.toLowerCase().trim();
  if (lower === 'admin' || lower.includes('admin')) return USER_ROLES.ADMIN;
  if (lower === 'approver') return USER_ROLES.APPROVER;
  return USER_ROLES.USER;
};
