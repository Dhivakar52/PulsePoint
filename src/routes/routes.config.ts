import type { UserRole } from "../dataTypes/roles";

export interface AppRouteConfig {
  path: string;
  name: string;
  protected: boolean;
  roles?: UserRole[];
  roleIds?: number[];
}

export const SETTINGS_ALLOWED_ROLE_IDS = [1];

export const adminSubPageRoles: Record<string, UserRole[]> = {
  "award-categories": ["admin"],
  "entities-departments": ["admin"],
  "nomination-cycle": ["admin"],
  "jury-panel-setup": ["admin"],
  "jury-evaluation-settings": ["admin"],
  "jury-role-mapping": ["admin"],
  "role-list": ["admin"],
};

export const getRoutes = (): AppRouteConfig[] => {
  return [
    {
      path: "/",
      name: "Login",
      protected: false,
    },
    {
      path: "/login",
      name: "Login",
      protected: false,
    },
    {
      path: "/create-account",
      name: "Create Account",
      protected: false,
    },
    {
      path: "/verify-account",
      name: "Verify Account",
      protected: false,
    },
    {
      path: "/login-otp",
      name: "OTP Verification",
      protected: false,
    },
    {
      path: "/home",
      name: "Home",
      protected: true,
    },
    {
      path: "/notifications",
      name: "Notifications",
      protected: true,
    },
    {
      path: "/create-request",
      name: "Create Request",
      protected: true,
    },
    {
      path: "/my-request",
      name: "My Request",
      protected: true,
    },
    {
      path: "/my-request/add-nomination",
      name: "Add Nomination",
      protected: true,
    },
    {
      path: "/self-nominations",
      name: "Self Nominations (Redirect)",
      protected: true,
    },
    {
      path: "/my-nominations",
      name: "My Nominations (Redirect)",
      protected: true,
    },
    {
      path: "/my-nominations/add-nomination",
      name: "Add Nomination (Redirect)",
      protected: true,
    },
    {
      path: "/approvals",
      name: "Approvals",
      protected: true,
    },
    {
      path: "/admin-setting",
      name: "Admin Setting",
      protected: true,
      roles: ["admin"],
      roleIds: SETTINGS_ALLOWED_ROLE_IDS,
    },
    ...Object.entries(adminSubPageRoles).map(([slug, roles]) => ({
      path: `/admin-setting/${slug}`,
      name: slug,
      protected: true,
      roles,
      roleIds: SETTINGS_ALLOWED_ROLE_IDS,
    })),
  ];
};

export const routes = getRoutes();
