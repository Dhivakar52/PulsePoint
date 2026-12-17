
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { UserRole } from '@/dataTypes/roles';
import type { PulsePointModuleDto } from '@/services/servicesApi';

export interface AuthPayload {
  token: string;
  refreshToken?: string | null;
  role: UserRole;
  userId?: number | null;
  tenantId?: number | null;
  tenantName?: string | null;
  tenantPath?: string | null;
  roleId?: number | null;
  roleName?: string | null;
  email?: string | null;
  name?: string | null;
  modules?: PulsePointModuleDto[] | null;
}

export interface AuthState {
  isAuthenticated: boolean;
  authToken: string | null;
  refreshToken: string | null;
  userRole: UserRole | null;
  userId: number | null;
  tenantId: number | null;
  tenantName: string | null;
  tenantPath: string | null;
  roleId: number | null;
  roleName: string | null;
  userEmail: string | null;
  userName: string | null;
  modules: PulsePointModuleDto[] | null;
  skipReturnTo: boolean;
  isLoading: boolean;
  hasHydrated: boolean;

  setAuth: (payload: AuthPayload) => void;
  setUserRole: (role: UserRole | null) => void;
  setLoading: (isLoading: boolean) => void;
  setHasHydrated: (hasHydrated: boolean) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      isAuthenticated: false,
      authToken: null,
      refreshToken: null,
      userRole: null,
      userId: null,
      tenantId: null,
      tenantName: null,
      tenantPath: null,
      roleId: null,
      roleName: null,
      userEmail: null,
      userName: null,
      modules: null,
      skipReturnTo: false,
      isLoading: false,
      hasHydrated: typeof window === 'undefined',

      setAuth: ({
        token,
        refreshToken = null,
        role,
        userId = null,
        tenantId = null,
        tenantName = null,
        tenantPath = null,
        roleId = null,
        roleName = null,
        email = null,
        name = null,
        modules = null,
      }) =>
        set({
          isAuthenticated: Boolean(token),
          authToken: token || null,
          refreshToken: refreshToken || null,
          userRole: role || null,
          userId: userId != null ? Number(userId) : null,
          tenantId: tenantId != null && Number.isFinite(Number(tenantId)) ? Number(tenantId) : null,
          tenantName: tenantName || null,
          tenantPath: tenantPath || null,
          roleId: roleId != null ? Number(roleId) : null,
          roleName: roleName || null,
          userEmail: email || null,
          userName: name || null,
          modules: Array.isArray(modules) ? modules : null,
          skipReturnTo: false,
          isLoading: false,
        }),

      setUserRole: (role) =>
        set({
          userRole: role,
          isAuthenticated: Boolean(role),
          skipReturnTo: false,
        }),

      setLoading: (isLoading) => set({ isLoading }),
      setHasHydrated: (hasHydrated) => set({ hasHydrated }),

      logout: () => {
        try {
          sessionStorage.removeItem('ea_nav_source');
        } catch {
          // ignore storage errors
        }
        set({
          isAuthenticated: false,
          authToken: null,
          refreshToken: null,
          userRole: null,
          userId: null,
          tenantId: null,
          tenantName: null,
          tenantPath: null,
          roleId: null,
          roleName: null,
          userEmail: null,
          userName: null,
          modules: null,
          skipReturnTo: true,
          isLoading: false,
        });
      },
    }),
    {
      name: 'auth-storage',
      storage: createJSONStorage(() => sessionStorage),
      partialize: (state) => ({
        isAuthenticated: state.isAuthenticated,
        authToken: state.authToken,
        refreshToken: state.refreshToken,
        userRole: state.userRole,
        userId: state.userId,
        tenantId: state.tenantId,
        tenantName: state.tenantName,
        tenantPath: state.tenantPath,
        roleId: state.roleId,
        roleName: state.roleName,
        userEmail: state.userEmail,
        userName: state.userName,
        modules: state.modules,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    }
  )
);
