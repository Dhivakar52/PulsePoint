import type { UserRole } from "../dataTypes/roles";

export interface AppRouteConfig {
  path: string;
  name: string;
  protected: boolean;
  roles?: UserRole[];
}

export const getRoutes = (): AppRouteConfig[] => {
  return [
    { path: "/", name: "Login", protected: false },
    { path: "/login", name: "Login", protected: false },
    { path: "/create-account", name: "Create Account", protected: false },
    { path: "/verify-account", name: "Verify Account", protected: false },
    { path: "/login-otp", name: "OTP Verification", protected: false },
    { path: "/dashboard", name: "Dashboard", protected: true },
    { path: "/inbox", name: "Inbox", protected: true },
    { path: "/invite", name: "Invite", protected: true },
    { path: "/ticket", name: "Ticket", protected: true },
    { path: "/redemption", name: "Redemption", protected: true },
    { path: "/survey-response", name: "Survey Response", protected: true },
    { path: "/search-patient", name: "SearchPatient", protected: true },
    { path: "/users", name: "Users", protected: true },
    { path: "/survey-configuration", name: "Survey Configuration", protected: true },
    { path: "/home", name: "Home", protected: true },
    { path: "/notifications", name: "Notifications", protected: true },
    { path: "/create-request", name: "Create Request", protected: true },
    { path: "/my-request", name: "My Request", protected: true },
    { path: "/profile-card", name: "Profile Card", protected: true },
  ];
};

export const routes = getRoutes();
