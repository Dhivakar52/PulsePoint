import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  User,
  Mail,
  Briefcase,
  Building2,
  Phone,
  BadgeCheck,
  ShieldCheck,
  Activity,
  CheckCircle2,
  XCircle,
  RefreshCw,
  AlertCircle,
  ArrowRight,
  Plus,
  Users,
} from 'lucide-react';
import { useAuthStore } from '@/store/useAuthStore';
import { fetchUsers, parseApiResponse, type ApiUser } from '@/services/servicesApi';

export const ProfileCardPage: React.FC = () => {
  const navigate = useNavigate();

  // Zustand auth store
  const authUserId = useAuthStore((state) => state.userId);
  const authRoleId = useAuthStore((state) => state.roleId);
  const authUserEmail = useAuthStore((state) => state.userEmail);
  const authUserName = useAuthStore((state) => state.userName);
  const authUserRole = useAuthStore((state) => state.userRole);

  const [userData, setUserData] = useState<ApiUser | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Fetch dynamic user profile from GET /api/users
  const loadUserProfile = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetchUsers({
        userID: authUserId && authUserId > 0 ? authUserId : undefined,
        userActive: true,
        pageNo: 1,
        recordCount: 100,
      });

      const users = parseApiResponse<ApiUser>(response);

      if (Array.isArray(users) && users.length > 0) {
        // Find matching record by UserID or fallback to first record
        let matched: ApiUser | null = null;
        if (authUserId && authUserId > 0) {
          matched = users.find((u) => Number(u.UserID) === Number(authUserId)) || users[0];
        } else {
          matched = users[0];
        }

        if (matched) {
          setUserData(matched);
        } else {
          setError('No user profile record matched the current account.');
        }
      } else {
        setError('No profile details returned from the server.');
      }
    } catch (err: unknown) {
      console.error('Error fetching user profile:', err);
      const errorMessage =
        err instanceof Error ? err.message : 'Failed to load user profile. Please try again.';
      setError(errorMessage);
    } finally {
      setIsLoading(false);
    }
  }, [authUserId]);

  useEffect(() => {
    loadUserProfile();
  }, [loadUserProfile]);

  // Derived display values
  const displayName = userData?.UserName?.trim() || authUserName || 'User';
  const displayEmail = userData?.Email?.trim() || authUserEmail || '—';
  const displayDesignation = userData?.Designation?.trim() || 'Designation Not Specified';
  const displayOrganization = userData?.TenantName?.trim() || 'SRM Tech';
  const displayPhone = userData?.PhoneNo?.trim() || 'Not Provided';
  const displayEmployeeCode = userData?.EmployeeCode?.trim() || 'Not Assigned';
  const displayRole =
    userData?.RoleName?.trim() || (authUserRole ? authUserRole.toUpperCase() : 'Standard User');

  // Active status check
  const isStatusActive = Boolean(
    userData?.IsUserActive === 'Active' ||
      userData?.IsUserActive === true ||
      userData?.IsUserActive === 1 ||
      userData?.IsUserActive === '1' ||
      (typeof userData?.IsUserActive === 'string' &&
        userData.IsUserActive.trim().toLowerCase() === 'active')
  );

  // Compute initials for the avatar
  const getInitials = (name: string): string => {
    if (!name || !name.trim()) return 'U';
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) {
      return parts[0].substring(0, 2).toUpperCase();
    }
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      {/* Page Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
              <ShieldCheck size={13} className="text-[#08805e]" />
              Enterprise Governance
            </span>
            {userData?.UserID && (
              <span className="text-xs text-slate-500 font-mono">
                User ID: #{userData.UserID}
              </span>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            My Profile
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Personal identity credentials, organizational role, and corporate parameters.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => loadUserProfile()}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs shadow-xs transition disabled:opacity-50 cursor-pointer"
            title="Refresh profile details"
          >
            <RefreshCw size={14} className={isLoading ? 'animate-spin text-[#08805e]' : 'text-slate-500'} />
            <span>Refresh</span>
          </button>

          {authRoleId === 1 && (
            <button
              type="button"
              onClick={() => navigate('/admin-setting/role-list')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs shadow-xs transition cursor-pointer"
            >
              <Users size={14} className="text-slate-500" />
              <span>User Directory</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => navigate('/create-request')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#08805e] hover:bg-[#066a4e] text-white font-semibold text-xs shadow-md shadow-emerald-700/20 transition cursor-pointer"
          >
            <Plus size={14} />
            <span>Create Request</span>
          </button>
        </div>
      </div>

      {/* Loading Skeleton State */}
      {isLoading && (
        <div className="space-y-6 animate-pulse">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="h-36 bg-gradient-to-r from-emerald-800 to-slate-900 p-6 flex justify-between items-start opacity-70">
              <div className="h-6 w-32 bg-white/20 rounded-full" />
              <div className="h-6 w-48 bg-white/20 rounded-full hidden sm:block" />
            </div>
            <div className="px-6 pb-6 pt-0 relative">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-14 mb-5">
                <div className="w-28 h-28 rounded-2xl bg-slate-200 p-1 shadow-lg border-4 border-white" />
                <div className="flex gap-2">
                  <div className="h-7 w-24 bg-slate-200 rounded-full" />
                  <div className="h-7 w-20 bg-slate-200 rounded-full" />
                </div>
              </div>
              <div className="space-y-2">
                <div className="h-8 w-60 bg-slate-200 rounded-md" />
                <div className="h-4 w-40 bg-slate-200 rounded-md" />
              </div>
            </div>
          </div>

          {/* Grid skeleton */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div key={idx} className="p-5 rounded-xl bg-white border border-slate-200 shadow-xs space-y-3">
                <div className="w-10 h-10 rounded-lg bg-slate-200" />
                <div className="h-3 w-24 bg-slate-200 rounded" />
                <div className="h-5 w-36 bg-slate-200 rounded" />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Error Fallback UI */}
      {!isLoading && error && (
        <div className="bg-rose-50/60 border border-rose-200 rounded-2xl p-6 sm:p-8 text-center space-y-4 shadow-sm">
          <div className="w-14 h-14 bg-rose-100 text-rose-600 rounded-2xl flex items-center justify-center mx-auto shadow-inner">
            <AlertCircle size={28} />
          </div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <h3 className="text-lg font-bold text-slate-900">Unable to Load Profile</h3>
            <p className="text-xs sm:text-sm text-slate-600">
              {error}
            </p>
          </div>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => loadUserProfile()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#08805e] hover:bg-[#066a4e] text-white font-semibold text-xs shadow-sm transition cursor-pointer"
            >
              <RefreshCw size={13} />
              <span>Try Again</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition cursor-pointer"
            >
              <span>Back to Dashboard</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Profile Content */}
      {!isLoading && !error && (
        <div className="space-y-6">
          {/* Main Hero Card */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            {/* Dual-Tone Banner (#08805e emerald to #0B132B navy) */}
            <div className="h-36 sm:h-40 bg-gradient-to-r from-[#08805e] via-[#096a4e] to-[#0B132B] p-6 flex items-start justify-between relative overflow-hidden text-white">
              {/* Subtle background glow */}
              <div className="absolute -right-8 -bottom-8 w-56 h-56 bg-emerald-400/15 rounded-full blur-3xl pointer-events-none" />
              <div className="absolute left-1/3 -top-10 w-44 h-44 bg-teal-500/10 rounded-full blur-2xl pointer-events-none" />

              <div className="relative z-10 flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-white/10 border border-white/20 backdrop-blur-md shadow-xs">
                  {isStatusActive ? (
                    <>
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                      <span>Active Profile</span>
                    </>
                  ) : (
                    <>
                      <span className="w-2 h-2 rounded-full bg-rose-400" />
                      <span>Inactive Profile</span>
                    </>
                  )}
                </span>
              </div>

              <span className="relative z-10 font-mono text-xs text-emerald-200/90 tracking-wider hidden sm:block">
                {displayOrganization} &bull; Identity Card
              </span>
            </div>

            {/* Profile Header Details & Avatar */}
            <div className="px-6 pb-6 pt-0 relative">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-14 sm:-mt-16 mb-5">
                {/* Avatar with Initials */}
                <div className="relative">
                  <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl bg-white p-1 shadow-xl border-4 border-white">
                    <div className="w-full h-full rounded-xl bg-gradient-to-br from-[#08805e] to-[#0B132B] text-white flex items-center justify-center text-3xl sm:text-4xl font-extrabold tracking-wider shadow-inner">
                      {getInitials(displayName)}
                    </div>
                  </div>
                  {isStatusActive && (
                    <span
                      className="absolute bottom-1 right-1 w-5 h-5 rounded-full bg-emerald-500 border-2 border-white shadow-xs"
                      title="Active"
                    />
                  )}
                </div>

                {/* Status Badges */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 shadow-2xs">
                    <ShieldCheck size={14} className="text-indigo-600" />
                    <span>{displayRole}</span>
                  </span>

                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border shadow-2xs ${
                      isStatusActive
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border-rose-200'
                    }`}
                  >
                    {isStatusActive ? (
                      <>
                        <CheckCircle2 size={13} className="text-emerald-600" />
                        <span>Active Account</span>
                      </>
                    ) : (
                      <>
                        <XCircle size={13} className="text-rose-600" />
                        <span>Inactive Account</span>
                      </>
                    )}
                  </span>
                </div>
              </div>

              {/* Name & Title */}
              <div className="space-y-1">
                <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                  {displayName}
                </h2>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-slate-600">
                  <span className="font-medium text-[#08805e] flex items-center gap-1.5">
                    <Briefcase size={14} className="text-[#08805e]" />
                    {displayDesignation}
                  </span>
                  <span className="text-slate-300">&bull;</span>
                  <span className="text-slate-500 flex items-center gap-1.5">
                    <Building2 size={14} className="text-slate-400" />
                    {displayOrganization}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* User Details Grid (8 Required Dynamic Fields) */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500">
              User Details &amp; Enterprise Attributes
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
              {/* 1. User Name */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs hover:shadow-md hover:border-emerald-300 transition duration-200 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#08805e] flex items-center justify-center shadow-inner">
                    <User size={20} />
                  </div>
                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                    Full Name
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block mb-0.5">User Name</span>
                  <p className="text-sm sm:text-base font-bold text-slate-900 truncate" title={displayName}>
                    {displayName}
                  </p>
                </div>
              </div>

              {/* 2. Email Address */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs hover:shadow-md hover:border-emerald-300 transition duration-200 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shadow-inner">
                    <Mail size={20} />
                  </div>
                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                    Official Email
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block mb-0.5">Email Address</span>
                  <p className="text-sm sm:text-base font-bold text-slate-900 truncate" title={displayEmail}>
                    {displayEmail}
                  </p>
                </div>
              </div>

              {/* 3. Designation */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs hover:shadow-md hover:border-emerald-300 transition duration-200 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center shadow-inner">
                    <Briefcase size={20} />
                  </div>
                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                    Title
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block mb-0.5">Designation</span>
                  <p className="text-sm sm:text-base font-bold text-slate-900 truncate" title={displayDesignation}>
                    {displayDesignation}
                  </p>
                </div>
              </div>

              {/* 4. Organization (TenantName) */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs hover:shadow-md hover:border-emerald-300 transition duration-200 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shadow-inner">
                    <Building2 size={20} />
                  </div>
                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                    Tenant
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block mb-0.5">Organization</span>
                  <p className="text-sm sm:text-base font-bold text-slate-900 truncate" title={displayOrganization}>
                    {displayOrganization}
                  </p>
                </div>
              </div>

              {/* 5. Phone Number */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs hover:shadow-md hover:border-emerald-300 transition duration-200 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shadow-inner">
                    <Phone size={20} />
                  </div>
                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                    Direct Contact
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block mb-0.5">Phone Number</span>
                  <p className="text-sm sm:text-base font-bold text-slate-900 truncate" title={displayPhone}>
                    {displayPhone}
                  </p>
                </div>
              </div>

              {/* 6. Employee Code */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs hover:shadow-md hover:border-emerald-300 transition duration-200 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shadow-inner">
                    <BadgeCheck size={20} />
                  </div>
                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                    Staff ID
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block mb-0.5">Employee Code</span>
                  <p className="text-sm sm:text-base font-bold font-mono text-slate-900 truncate" title={displayEmployeeCode}>
                    {displayEmployeeCode}
                  </p>
                </div>
              </div>

              {/* 7. Role */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs hover:shadow-md hover:border-emerald-300 transition duration-200 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center shadow-inner">
                    <ShieldCheck size={20} />
                  </div>
                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                    Authorization
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block mb-0.5">Role</span>
                  <p className="text-sm sm:text-base font-bold text-slate-900 truncate" title={displayRole}>
                    {displayRole}
                  </p>
                </div>
              </div>

              {/* 8. Account Status */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs hover:shadow-md hover:border-emerald-300 transition duration-200 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-3">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shadow-inner ${
                      isStatusActive
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    <Activity size={20} />
                  </div>
                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                    Account Status
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block mb-0.5">Status</span>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                        isStatusActive
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-rose-50 text-rose-700 border-rose-200'
                      }`}
                    >
                      {isStatusActive ? (
                        <>
                          <CheckCircle2 size={12} />
                          <span>Active</span>
                        </>
                      ) : (
                        <>
                          <XCircle size={12} />
                          <span>Inactive</span>
                        </>
                      )}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Navigation Footer Banner */}
          <div className="rounded-2xl bg-gradient-to-r from-slate-900 to-[#0B132B] text-white p-5 sm:p-6 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-sm">
            <div className="space-y-1 text-center sm:text-left">
              <h4 className="text-sm sm:text-base font-bold text-white">
                Need to submit a nomination or check status?
              </h4>
              <p className="text-xs text-slate-400">
                Quickly jump to your workflows, track approvals, or manage your requests.
              </p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => navigate('/my-request')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold text-xs border border-white/15 transition cursor-pointer"
              >
                <span>My Requests</span>
                <ArrowRight size={13} />
              </button>
              <button
                type="button"
                onClick={() => navigate('/create-request')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#08805e] hover:bg-[#066a4e] text-white font-semibold text-xs transition cursor-pointer shadow-sm"
              >
                <span>Create Request</span>
                <ArrowRight size={13} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProfileCardPage;
