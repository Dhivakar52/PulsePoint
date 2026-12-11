import React, { type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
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
  const hasHydrated = useAuthStore((state) => state.hasHydrated);
  const isAuthLoading = useAuthStore((state) => state.isLoading);
  const userRole = propUserRole !== undefined ? propUserRole : storeUserRole;
  const roleId = propRoleId !== undefined ? propRoleId : storeRoleId;

  if (!hasHydrated || isAuthLoading) {
    return <FullPageLoader />;
  }

  // Unauthenticated user redirection
  if (!userRole && roleId == null) {
    // Preserve intended destination path so login can return user directly to request
    return <Navigate to="/" state={{ from: location }} replace />;
  }

  // RoleID-based restriction check (e.g., Settings strictly requires roleId === 1)
  if (allowedRoleIds && allowedRoleIds.length > 0) {
    if (roleId == null || !allowedRoleIds.map(Number).includes(Number(roleId))) {
      return <Navigate to="/home" replace />;
    }
  }

  // UserRole-based restriction check
  if (allowedRoles && allowedRoles.length > 0) {
    if (!userRole || !allowedRoles.includes(userRole)) {
      return <Navigate to="/home" replace />;
    }
  }

  return <>{children}</>;
};

export default ProtectedRoute;
