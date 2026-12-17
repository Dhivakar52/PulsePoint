import React, { type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import {
  getDefaultRouteForSession,
  isRouteAllowedForSession,
} from '../config/menu.config';
import type { UserRole } from '../dataTypes/roles';
import { useAuthStore } from '../store/useAuthStore';
import FullPageLoader from './FullPageLoader';

interface ProtectedRouteProps {
  userRole?: UserRole | null;
  roleId?: number | null;
  allowedRoles?: UserRole[];
  allowedRoleIds?: number[];
  children: ReactNode;
}

const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  userRole: propUserRole,
  roleId: propRoleId,
  allowedRoles,
  allowedRoleIds,
  children,
}) => {
  const location = useLocation();
  const storeUserRole = useAuthStore((state) => state.userRole);
  const storeRoleId = useAuthStore((state) => state.roleId);
  const tenantId = useAuthStore((state) => state.tenantId);
  const modules = useAuthStore((state) => state.modules);
  const skipReturnTo = useAuthStore((state) => state.skipReturnTo);
  const hasHydrated = useAuthStore((state) => state.hasHydrated);
  const isAuthLoading = useAuthStore((state) => state.isLoading);
  const userRole = propUserRole !== undefined ? propUserRole : storeUserRole;
  const roleId = propRoleId !== undefined ? propRoleId : storeRoleId;

  if (!hasHydrated || isAuthLoading) {
    return <FullPageLoader />;
  }

  // Unauthenticated user redirection
  if (!userRole && roleId == null) {
    // Preserve intended destination only for deep-links, never after an explicit logout
    return (
      <Navigate
        to="/"
        state={skipReturnTo ? undefined : { from: location }}
        replace
      />
    );
  }

  const fallbackRoute = getDefaultRouteForSession(
    roleId,
    tenantId,
    modules,
    userRole
  );

  // Module/Screen permission check from backend loginDto.Module
  if (!isRouteAllowedForSession(location.pathname, modules, userRole)) {
    return <Navigate to={fallbackRoute} replace />;
  }

  // RoleID-based restriction check (when explicitly configured on a route)
  if (allowedRoleIds && allowedRoleIds.length > 0) {
    if (roleId == null || !allowedRoleIds.map(Number).includes(Number(roleId))) {
      return <Navigate to={fallbackRoute} replace />;
    }
  }

  // UserRole-based restriction check
  if (allowedRoles && allowedRoles.length > 0) {
    if (!userRole || !allowedRoles.includes(userRole)) {
      return <Navigate to={fallbackRoute} replace />;
    }
  }

  return <>{children}</>;
};

export default ProtectedRoute;
