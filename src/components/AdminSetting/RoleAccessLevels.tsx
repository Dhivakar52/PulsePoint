import React, { useState, useMemo, useEffect, useCallback, useRef } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Users, Pencil, UserX, UserCheck, User, Mail, Briefcase } from "lucide-react";
import { DataTable } from "@/common/Datatable";
import { TableSearch } from "@/common/TableSearch";
import { Pagination } from "@/common/Pagination";
import { TableToolbarActions } from "@/common/TableToolbarActions";
import { ActionMenu } from "@/common/ActionMenu";
import { FieldLabel } from "@/components/FormPrimitives";
import {
  AuthInputField,
  AuthPhoneField,
  AuthPasswordField,
  PasswordStrengthChecklist,
} from "@/pages/auth/Login/AuthComponents";
import {
  isValidEmailFormat,
  isValidPhoneNumber,
  validatePasswordStrength,
} from "@/pages/auth/Login/authHelpers";
import { cn, exportToCsv } from "@/lib/utils";
import { toast } from "@/components/ui/sonner";
import {
  extractApiTotalCount,
  fetchUsers,
  fetchGroups,
  fetchRoles,
  normalizeServerPageRows,
  saveUser,
  updateUser,
  parseApiResponse,
  type UserParams,
  type ApiUser,
  type SaveUserModel,
} from "@/services/servicesApi";
import { useAuthStore } from "@/store/useAuthStore";
import { useDebouncedSearch } from "@/hooks/useDebouncedSearch";

const VERTICALS = [
  "SRM Hospital",
  "SRM University",
  "Global Holdings",
  "SRM Tech",
  "Puthiya Thalaimurai",
  "SRM MHS",
  "SRMAP",
  "SRM Research",
  "SRM Holdings",
  "PT",
];
const ROLES = ["admin", "user"] as const;

export interface EnterpriseUser {
  id: string;
  userId?: number;
  tenantId?: number;
  name: string;
  firstName?: string;
  lastName?: string;
  email: string;
  password?: string;
  designation: string;
  vertical: string; // Group / Tenant display name
  role: "admin" | "user";
  roleId?: number;
  roleName?: string;
  active: boolean;
  altEmail?: string;
  phoneNo?: string;
  altPhoneNo?: string;
}

const normalizeStoredPhone = (value?: string | null): string => {
  if (!value) return "";
  const digits = value.replace(/\D/g, "");
  if (digits.length > 10 && digits.startsWith("91")) {
    return digits.slice(-10);
  }
  return digits.slice(0, 10);
};

export interface TenantOption {
  TenantID: number;
  TenantName: string;
}

export interface RoleOption {
  RoleID: number;
  RoleName: string;
}

export const RoleAccessLevels: React.FC = () => {
  const [users, setUsers] = useState<EnterpriseUser[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [totalRecords, setTotalRecords] = useState<number>(0);

  // Dynamic Metadata
  const [tenantsList, setTenantsList] = useState<TenantOption[]>([]);
  const [rolesList, setRolesList] = useState<RoleOption[]>([]);
  const [isTenantsLoading, setIsTenantsLoading] = useState<boolean>(false);
  const [tenantsError, setTenantsError] = useState<string | null>(null);
  const [isRolesLoading, setIsRolesLoading] = useState<boolean>(false);
  const [rolesError, setRolesError] = useState<string | null>(null);

  // Table Filters
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [verticalFilter, setVerticalFilter] = useState("all"); // Group filter

  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
  const [draftRole, setDraftRole] = useState("all");
  const [draftStatus, setDraftStatus] = useState("all");
  const [draftVertical, setDraftVertical] = useState("all");

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const tenantsListRef = useRef<TenantOption[]>([]);
  const fetchSeqRef = useRef(0);
  const resetPage = useCallback(() => setCurrentPage(1), []);
  const debouncedSearch = useDebouncedSearch(search, resetPage, 400);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [editingUser, setEditingUser] = useState<EnterpriseUser | null>(null);
  const [formFirstName, setFormFirstName] = useState("");
  const [formLastName, setFormLastName] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formAltEmail, setFormAltEmail] = useState("");
  const [formPhoneNo, setFormPhoneNo] = useState("");
  const [formAltPhoneNo, setFormAltPhoneNo] = useState("");
  const [formDesignation, setFormDesignation] = useState("");
  const [formVertical, setFormVertical] = useState("");
  const [formRole, setFormRole] = useState<"admin" | "user" | "">("");
  const [formActive, setFormActive] = useState<"Active" | "Inactive" | "">("");
  const [formPassword, setFormPassword] = useState("");
  const [formConfirmPassword, setFormConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const sessionEmail = useAuthStore((state) => state.userEmail) || "admin@srmtech.com";

  // Load Tenants (Groups) & Roles Metadata dynamically from APIs
  const loadMetadata = useCallback(async () => {
    setIsTenantsLoading(true);
    setIsRolesLoading(true);
    setTenantsError(null);
    setRolesError(null);

    const [tenantsResult, rolesResult] = await Promise.allSettled([
      fetchGroups({ pageNo: 1, recordCount: 100 }),
      fetchRoles({ pageNo: 1, recordCount: 100 }),
    ]);

    if (tenantsResult.status === "fulfilled") {
      const parsed = parseApiResponse<Record<string, unknown>>(tenantsResult.value);
      const mappedTenants: TenantOption[] = parsed
        .map((t) => ({
          TenantID: Number(t.TenantID ?? t.tenantID ?? t.id ?? t.ID ?? 0),
          TenantName: String(t.TenantName ?? t.tenantName ?? t.name ?? t.Name ?? "").trim(),
        }))
        .filter((t) => t.TenantID > 0 && t.TenantName !== "");

      tenantsListRef.current = mappedTenants;
      setTenantsList(mappedTenants);
      setIsTenantsLoading(false);
    } else {
      console.error("Failed to load tenants:", tenantsResult.reason);
      setTenantsError("Unable to load groups");
      setIsTenantsLoading(false);
    }

    if (rolesResult.status === "fulfilled") {
      const parsed = parseApiResponse<Record<string, unknown>>(rolesResult.value);
      const mappedRoles: RoleOption[] = parsed
        .map((r) => ({
          RoleID: Number(r.RoleID ?? r.roleID ?? r.id ?? r.ID ?? 0),
          RoleName: String(r.RoleName ?? r.roleName ?? r.name ?? r.Name ?? "").trim(),
        }))
        .filter((r) => r.RoleID > 0 && r.RoleName !== "");

      setRolesList(mappedRoles);
      setIsRolesLoading(false);
    } else {
      console.error("Failed to load roles:", rolesResult.reason);
      setRolesError("Unable to load roles");
      setIsRolesLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMetadata();
  }, [loadMetadata]);

  // Fetch Users from API with server-side pagination
  const loadUsers = useCallback(async () => {
    const fetchSeq = ++fetchSeqRef.current;
    setIsLoading(true);
    try {
      const params: UserParams = {
        pageNo: currentPage,
        recordCount: pageSize,
      };

      if (debouncedSearch) {
        params.searchText = debouncedSearch;
      }

      // Role filter
      if (roleFilter !== "all") {
        if (roleFilter === "admin" || roleFilter === "1") {
          params.roleID = 1;
        } else if (roleFilter === "user" || roleFilter === "2") {
          params.roleID = 2;
        } else {
          const num = Number(roleFilter);
          if (!isNaN(num)) params.roleID = num;
        }
      }

      // Status filter
      if (statusFilter === "active") {
        params.userActive = true;
      } else if (statusFilter === "inactive") {
        params.userActive = false;
      } else {
        params.userActive = "";
      }

      // Group (Tenant) filter
      if (verticalFilter !== "all") {
        const match = tenantsListRef.current.find(
          (t) =>
            String(t.TenantID) === verticalFilter ||
            t.TenantName.toLowerCase() === verticalFilter.toLowerCase()
        );
        if (match) {
          params.tenantID = match.TenantID;
        } else {
          const num = Number(verticalFilter);
          if (!isNaN(num)) params.tenantID = num;
        }
      }

      const res = await fetchUsers(params);
      if (fetchSeq !== fetchSeqRef.current) return;

      const parsed = parseApiResponse<ApiUser>(res);
      if (parsed.length === 0 && currentPage > 1) {
        setCurrentPage(1);
        return;
      }

      if (parsed.length > 0) {
        setTotalRecords(extractApiTotalCount(parsed, 0));
        const mapped: EnterpriseUser[] = parsed.map((u) => {
          const userName = String(u.UserName || u.Email || "").trim();
          const nameParts = userName.split(/\s+/);
          const firstName = String(u.FirstName ?? nameParts[0] ?? "").trim();
          const lastName = String(u.LastName ?? nameParts.slice(1).join(" ")).trim();
          const isActive =
            typeof u.IsUserActive === "string"
              ? u.IsUserActive.toLowerCase() === "active"
              : Boolean(u.IsUserActive);

          const isAdm =
            (u.RoleName && u.RoleName.toLowerCase() === "admin") ||
            Number(u.RoleID) === 1;

          const rawRecord = u as Record<string, unknown>;
          const rawTenantId =
            rawRecord.TenantID ??
            rawRecord.tenantID;
          const tenantId = Number(rawTenantId);
          const rawAltEmail = String(
            rawRecord.AlternativeEmail ?? rawRecord.alternativeEmail ?? ""
          ).trim();
          const rawPhoneNo = String(u.PhoneNo ?? rawRecord.phoneNo ?? "").trim();
          const rawAltPhoneNo = String(
            rawRecord.AlternativePhoneNo ?? rawRecord.alternativePhoneNo ?? ""
          ).trim();

          return {
            id: String(u.UserID),
            userId: u.UserID,
            tenantId: Number.isInteger(tenantId) && tenantId > 0 ? tenantId : undefined,
            name: [firstName, lastName].filter(Boolean).join(" ") || userName,
            firstName,
            lastName,
            email: u.Email,
            altEmail: rawAltEmail || undefined,
            designation: u.Designation || "—",
            vertical: u.TenantName || "—",
            role: isAdm ? "admin" : "user",
            roleId: u.RoleID,
            roleName: u.RoleName,
            active: isActive,
            phoneNo: rawPhoneNo || undefined,
            altPhoneNo: rawAltPhoneNo || undefined,
          };
        });
        setUsers(normalizeServerPageRows(mapped, currentPage, pageSize));
      } else {
        setUsers([]);
        setTotalRecords(0);
      }
    } catch (err) {
      if (fetchSeq !== fetchSeqRef.current) return;
      console.error("Failed to fetch users:", err);
      toast.error("Failed to load users from server.");
      setUsers([]);
      setTotalRecords(0);
    } finally {
      if (fetchSeq === fetchSeqRef.current) {
        setIsLoading(false);
      }
    }
  }, [currentPage, pageSize, debouncedSearch, roleFilter, statusFilter, verticalFilter]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  // Active filter check
  const hasActiveFilters =
    roleFilter !== "all" || statusFilter !== "all" || verticalFilter !== "all";

  const activeFilterCount =
    (roleFilter !== "all" ? 1 : 0) +
    (statusFilter !== "all" ? 1 : 0) +
    (verticalFilter !== "all" ? 1 : 0);

  const handleOpenFilterPanel = () => {
    setDraftRole(roleFilter);
    setDraftStatus(statusFilter);
    setDraftVertical(verticalFilter);
    setIsFilterPanelOpen(true);
  };

  const handleApplyFilters = () => {
    setRoleFilter(draftRole);
    setStatusFilter(draftStatus);
    setVerticalFilter(draftVertical);
    setCurrentPage(1);
    setIsFilterPanelOpen(false);
    toast.success("Filters applied.");
  };

  const handleResetFilters = () => {
    setDraftRole("all");
    setDraftStatus("all");
    setDraftVertical("all");
    setRoleFilter("all");
    setStatusFilter("all");
    setVerticalFilter("all");
    setCurrentPage(1);
    setIsFilterPanelOpen(false);
    toast.info("Filters cleared.");
  };

  const filterPanelContent = (
    <div className="space-y-5 text-xs">
      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
          Security Role
        </label>
        <select
          value={draftRole}
          onChange={(e) => setDraftRole(e.target.value)}
          className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-700 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 transition"
        >
          <option value="all">Select Role</option>
          {rolesList.map((r) => (
            <option key={r.RoleID} value={String(r.RoleID)}>
              {r.RoleName}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
          Account Status
        </label>
        <select
          value={draftStatus}
          onChange={(e) => setDraftStatus(e.target.value)}
          className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-700 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 transition"
        >
          <option value="all">Select Status</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
          Group
        </label>
        <select
          value={draftVertical}
          onChange={(e) => setDraftVertical(e.target.value)}
          className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-700 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 transition"
        >
          <option value="all">Select Group</option>
          {tenantsList.map((t) => (
            <option key={t.TenantID} value={String(t.TenantID)}>
              {t.TenantName}
            </option>
          ))}
        </select>
      </div>
    </div>
  );

  // Admin Guard from Prototype
  const adminGuard = (user: EnterpriseUser, newRoleId: number, newActive: boolean) => {
    if (user.email.toLowerCase() === sessionEmail.toLowerCase() && !newActive) {
      return "You cannot deactivate your own administrative account.";
    }
    const wasActiveAdmin =
      (user.role === "admin" || user.roleId === 1) && user.active;

    const matchedRole = rolesList.find((r) => r.RoleID === newRoleId);
    const isNewRoleAdmin =
      newRoleId === 1 ||
      matchedRole?.RoleName.toLowerCase() === "admin";

    if (
      wasActiveAdmin &&
      (!isNewRoleAdmin || !newActive) &&
      users.filter((u) => (u.role === "admin" || u.roleId === 1) && u.active).length <= 1
    ) {
      return "At least one active administrator is required to maintain system access.";
    }
    return "";
  };

  // Toggle user active status
  const handleToggleUser = (user: EnterpriseUser) => {
    const newActive = !user.active;
    if (!newActive) {
      const guard = adminGuard(user, user.roleId || (user.role === "admin" ? 1 : 2), false);
      if (guard) {
        toast.error(guard);
        return;
      }
    }
    const updated = users.map((u) => (u.id === user.id ? { ...u, active: newActive } : u));
    setUsers(updated);
    toast.success(`User ${user.name} ${newActive ? "activated" : "deactivated"}.`);
  };

  const clearFieldError = (field: string) => {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  // Open modal for Create (Add Enterprise User)
  const handleAddUser = () => {
    setEditingUser(null);
    setFormFirstName("");
    setFormLastName("");
    setFormEmail("");
    setFormAltEmail("");
    setFormPhoneNo("");
    setFormAltPhoneNo("");
    setFormDesignation("");
    setFormVertical("");
    setFormRole("");
    setFormActive("");
    setFormPassword("");
    setFormConfirmPassword("");
    setShowPassword(false);
    setShowConfirmPassword(false);
    setErrors({});
    setIsModalOpen(true);
  };

  // Open modal for Edit
  const handleEditUser = (user: EnterpriseUser) => {
    setEditingUser(user);
    const nameParts = user.name.trim().split(/\s+/);
    setFormFirstName(user.firstName ?? nameParts[0] ?? "");
    setFormLastName(user.lastName ?? nameParts.slice(1).join(" "));
    setFormEmail(user.email);
    setFormAltEmail(user.altEmail ?? "");
    setFormPhoneNo(normalizeStoredPhone(user.phoneNo));
    setFormAltPhoneNo(normalizeStoredPhone(user.altPhoneNo));
    setFormDesignation(user.designation);

    // Match Group (Tenant)
    const matchedTenant = tenantsList.find(
      (t) =>
        (user.tenantId !== undefined && t.TenantID === user.tenantId) ||
        t.TenantName.toLowerCase() === user.vertical.toLowerCase() ||
        String(t.TenantID) === String(user.tenantId)
    );
    setFormVertical(
      matchedTenant?.TenantName ?? (user.vertical === "—" ? "" : user.vertical)
    );

    // Match Security Role
    const matchedRole = rolesList.find(
      (r) =>
        (user.roleId !== undefined && r.RoleID === user.roleId) ||
        r.RoleName.toLowerCase() === user.role.toLowerCase() ||
        (user.roleName && r.RoleName.toLowerCase() === user.roleName.toLowerCase())
    );
    setFormRole(
      matchedRole?.RoleName.toLowerCase() === "admin" || user.role === "admin"
        ? "admin"
        : "user"
    );

    setFormActive(user.active ? "Active" : "Inactive");
    setFormPassword("");
    setFormConfirmPassword("");
    setShowPassword(false);
    setShowConfirmPassword(false);
    setErrors({});
    setIsModalOpen(true);
  };

  // Submit Modal
  const handleSubmitModal = async (e: React.FormEvent) => {
    e.preventDefault();
    const newErrors: Record<string, string> = {};

    const firstName = formFirstName.trim();
    const lastName = formLastName.trim();
    const name = [firstName, lastName].filter(Boolean).join(" ");
    const email = formEmail.trim().toLowerCase();
    const alternativeEmail = formAltEmail.trim().toLowerCase();
    const phoneNo = formPhoneNo.trim();
    const alternativePhoneNo = formAltPhoneNo.trim();
    const designation = formDesignation.trim();

    if (!firstName) newErrors.firstName = "First name is required.";
    if (!lastName) newErrors.lastName = "Last name is required.";

    if (!editingUser) {
      if (!email || !isValidEmailFormat(email)) {
        newErrors.email = "Enter a valid email address.";
      } else if (
        !email.endsWith("@srmtech.com") &&
        !email.endsWith("@srmuniv.ac.in") &&
        !email.endsWith("@srmist.edu.in")
      ) {
        newErrors.email = "Must use an approved SRM domain (@srmtech.com, @srmuniv.ac.in, @srmist.edu.in).";
      } else if (users.some((u) => u.email.toLowerCase() === email)) {
        newErrors.email = "A user with this email already exists.";
      }
    }

    if (alternativeEmail) {
      if (!isValidEmailFormat(alternativeEmail)) {
        newErrors.alternativeEmail = "Enter a valid alternative email address.";
      } else if (email && alternativeEmail === email) {
        newErrors.alternativeEmail =
          "Alternative email must differ from primary email address.";
      }
    }

    if (!phoneNo) {
      if (!editingUser || Boolean(editingUser.phoneNo)) {
        newErrors.phoneNo = "Phone number is required.";
      }
    } else if (!isValidPhoneNumber(phoneNo)) {
      newErrors.phoneNo = "Enter a valid 10-digit phone number.";
    }

    if (alternativePhoneNo) {
      if (!isValidPhoneNumber(alternativePhoneNo)) {
        newErrors.alternativePhoneNo =
          "Enter a valid 10-digit alternative phone number.";
      } else if (phoneNo && alternativePhoneNo === phoneNo) {
        newErrors.alternativePhoneNo =
          "Alternative phone number must differ from primary phone number.";
      }
    }

    if (!editingUser) {
      const strengthError = validatePasswordStrength(formPassword);
      if (strengthError) {
        newErrors.password = strengthError;
      }
      if (!formConfirmPassword) {
        newErrors.confirmPassword = "Confirm your password.";
      } else if (formPassword !== formConfirmPassword) {
        newErrors.confirmPassword = "Password and confirmation do not match.";
      }
    } else if (formPassword || formConfirmPassword) {
      const strengthError = validatePasswordStrength(formPassword);
      if (strengthError) {
        newErrors.password = strengthError;
      }
      if (!formConfirmPassword) {
        newErrors.confirmPassword = "Confirm your password.";
      } else if (formPassword !== formConfirmPassword) {
        newErrors.confirmPassword = "Password and confirmation do not match.";
      }
    }

    if (!designation) newErrors.designation = "Designation is required.";
    if (!formVertical) newErrors.vertical = "Select a group.";
    if (!formRole) newErrors.role = "Select a security role.";
    if (!formActive) newErrors.active = "Select an account status.";

    const active = formActive === "Active";
    const selectedRole = rolesList.find(
      (r) => r.RoleName.toLowerCase() === formRole.toLowerCase()
    );
    const selectedRoleId = selectedRole?.RoleID ?? (formRole === "admin" ? 1 : 2);

    if (editingUser && formRole) {
      const guard = adminGuard(editingUser, selectedRoleId, active);
      if (guard) newErrors.role = guard;
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      toast.error("Please resolve the highlighted validation errors.");
      return;
    }

    // Determine tenantID from selected vertical
    const matchedTenant = tenantsList.find(
      (t) =>
        t.TenantName.toLowerCase() === formVertical.toLowerCase() ||
        String(t.TenantID) === formVertical
    );
    const tenantID = matchedTenant ? matchedTenant.TenantID : (tenantsList[0]?.TenantID || 1);

    // Determine roleID from roles metadata
    let roleID = formRole === "admin" ? 1 : 2;
    const matchedRole = rolesList.find(
      (r) => r.RoleName?.toLowerCase() === formRole.toLowerCase()
    );
    if (matchedRole) {
      roleID = matchedRole.RoleID;
    } else if (editingUser?.roleId && editingUser.role === formRole) {
      roleID = editingUser.roleId;
    }

    const storedUserId = Number(
      useAuthStore.getState().userId ||
      1
    );

    const payload: SaveUserModel = {
      ...(editingUser
        ? { userID: editingUser.userId ?? Number(editingUser.id) }
        : {}),
      tenantID,
      firstName,
      lastName,
      phoneNo: phoneNo || editingUser?.phoneNo || "",
      alternativePhoneNo,
      email,
      alternativeEmail,
      pwdHash: formPassword || editingUser?.password || "",
      designation,
      isUserActive: active,
      roleID,
      createdBy: storedUserId,
      updatedBy: storedUserId,
    };

    setIsSaving(true);
    try {
      if (editingUser) {
        const userid = editingUser.userId ?? Number(editingUser.id);
        const res = await updateUser(userid, payload);
        if (res && typeof res === "object" && "success" in res && (res as { success: unknown }).success === false) {
          throw new Error(String((res as { message?: unknown }).message || "Failed to update user."));
        }
        toast.success(`User ${name} successfully updated.`);
      } else {
        const res = await saveUser(payload);
        if (res && typeof res === "object" && "success" in res && (res as { success: unknown }).success === false) {
          throw new Error(String((res as { message?: unknown }).message || "Failed to create user."));
        }
        toast.success(`User ${name} created successfully.`);
      }

      setIsModalOpen(false);
      await loadUsers();
    } catch (err: unknown) {
      console.error(editingUser ? "Failed to update user:" : "Failed to create user:", err);
      const errorMsg =
        err instanceof Error
          ? err.message
          : err && typeof err === "object" && "message" in err
            ? String((err as { message: unknown }).message)
            : editingUser
              ? "Failed to update user. Please try again."
              : "Failed to create user. Please try again.";
      toast.error(errorMsg);
    } finally {
      setIsSaving(false);
    }
  };

  const handleExportUsers = () => {
    const exportData = users.map((u) => ({
      "Full Name": u.name,
      "Official Email": u.email,
      "Designation": u.designation,
      "Group": u.vertical,
      "Role": u.role === "admin" ? "Admin" : "User",
      "Status": u.active ? "Active" : "Inactive",
    }));
    exportToCsv(exportData, "users-directory.csv");
    toast.success("Users directory exported to CSV successfully.");
  };

  // Columns definition matching HTML prototype
  const columns = useMemo<ColumnDef<EnterpriseUser>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Full Name",
        cell: ({ row }) => (
          <div className="font-semibold text-slate-900 whitespace-nowrap min-w-[9rem]">
            {row.original.name}
          </div>
        ),
      },
      {
        accessorKey: "email",
        header: "Official Email",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-600 whitespace-nowrap min-w-[11rem]">
            {row.original.email}
          </span>
        ),
      },
      {
        accessorKey: "designation",
        header: "Designation",
        cell: ({ row }) => (
          <span className="text-slate-800 text-xs whitespace-nowrap min-w-[10rem]">
            {row.original.designation}
          </span>
        ),
      },
      {
        accessorKey: "vertical",
        header: "Group",
        cell: ({ row }) => (
          <span className="text-xs font-medium text-slate-700 whitespace-nowrap min-w-[11rem]">
            {row.original.vertical}
          </span>
        ),
      },
      {
        accessorKey: "role",
        header: "Role",
        cell: ({ row }) => {
          const isAdmin = row.original.role === "admin";
          return (
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold ${isAdmin
                ? "bg-purple-50 text-purple-700 border border-purple-200/60"
                : "bg-slate-100 text-slate-700 border border-slate-200/60"
                }`}
            >
              {isAdmin ? "Admin" : "User"}
            </span>
          );
        },
      },
      {
        accessorKey: "active",
        header: "Status",
        cell: ({ row }) => {
          const isActive = row.original.active;
          return (
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ${isActive
                ? "bg-emerald-50 text-emerald-700 border border-emerald-200/60"
                : "bg-rose-50 text-rose-700 border border-rose-200/60"
                }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${isActive ? "bg-emerald-600" : "bg-rose-600"
                  }`}
              />
              <span>{isActive ? "Active" : "Inactive"}</span>
            </span>
          );
        },
      },
      {
        id: "actions",
        header: "Actions",
        cell: ({ row }) => {
          const u = row.original;
          return (
            <div className="flex items-center justify-center w-full">
              <ActionMenu
                item={u}
                actions={[
                  {
                    label: "Edit User",
                    icon: <Pencil className="w-4 h-4 text-blue-600 mr-2" />,
                    onClick: () => handleEditUser(u),
                  },
                  {
                    label: u.active ? "Deactivate Account" : "Activate Account",
                    icon: u.active ? (
                      <UserX className="w-4 h-4 text-rose-600 mr-2" />
                    ) : (
                      <UserCheck className="w-4 h-4 text-emerald-600 mr-2" />
                    ),
                    variant: u.active ? ("danger" as const) : ("success" as const),
                    onClick: () => handleToggleUser(u),
                  },
                ]}
              />
            </div>
          );
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [users, sessionEmail, hasActiveFilters, activeFilterCount]
  );

  return (
    <div className="p-3.5 sm:p-5 md:p-6 space-y-5">
      {/* Main Card with Table and Filter Header matching Approval List reference */}
      <section className="card bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        {/* Top Header matching reference screenshot */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
          {/* Left: Icon Badge + Title + Subtitle */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100/60 shadow-xs">
              <Users className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
                Groups &amp; Users Directory
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Manage employee roles, approval permissions, and organizational groups
              </p>
            </div>
          </div>

          {/* Right: Search, Actions, Add Button */}
          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            <div className="w-full sm:w-64 md:w-72">
              <TableSearch
                value={search}
                onChange={setSearch}
                placeholder="Search by name, email, designation..."
                allowClear
              />
            </div>

            <TableToolbarActions
              isFilterOpen={isFilterPanelOpen}
              onOpenFilter={handleOpenFilterPanel}
              onCloseFilter={() => setIsFilterPanelOpen(false)}
              onApplyFilters={handleApplyFilters}
              onClearFilters={handleResetFilters}
              filterPanelTitle="Filter Users Directory"
              filterPanelContent={filterPanelContent}
              hasActiveFilters={hasActiveFilters}
              activeFilterCount={activeFilterCount}
              onExport={handleExportUsers}
              exportTitle="Export Users CSV"
              onPrint={() => window.print()}
              onAdd={handleAddUser}
              addTitle="Add Enterprise User"
              showFilterAction={false}
            />
          </div>
        </div>

        {/* Reusable Data Table with contained horizontal scroll and aligned cells */}
        <DataTable
          columns={columns}
          data={users}
          isLoading={isLoading}
          skeletonRows={pageSize || 10}
          emptyMessage="No users match your search query."
          tableClassName="tbl"
          headerClassName="bg-[#0B132B]"
          headCellClassName="text-xs font-semibold text-white tracking-normal py-3.5 px-4"
          cellClassName="py-3.5 px-4 text-xs border-b border-slate-100"
          rowClassName="hover:bg-slate-50/80 transition"
        />

        {/* Reusable Shared Pagination */}
        {totalRecords > 0 && (
          <div className="p-4 border-t border-slate-100 bg-white">
            <Pagination
              currentPage={currentPage}
              pageSize={pageSize}
              totalRecords={totalRecords}
              onPageChange={setCurrentPage}
              onPageSizeChange={(newSize) => {
                setPageSize(newSize);
                setCurrentPage(1);
              }}
              pageSizeOptions={[5, 10, 25, 50, 100]}
            />
          </div>
        )}
      </section>

      {/* Add / Edit Enterprise User Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-[560px] w-full shadow-2xl border border-slate-100 overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between p-5 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-lg flex items-center gap-2">
                <i className={`fa-solid ${editingUser ? "fa-user-pen text-blue-600" : "fa-user-plus text-[#08805e]"}`}></i>
                {editingUser ? "Edit Enterprise User" : "Add Enterprise User"}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-xl leading-none cursor-pointer p-1"
                aria-label="Close"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleSubmitModal} className="p-5 sm:p-6 overflow-y-auto space-y-3.5" noValidate>
              {/* First and Last Name */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <AuthInputField
                  id="user-first-name"
                  label="First Name"
                  required
                  value={formFirstName}
                  disabled={isSaving}
                  onChange={(val) => {
                    setFormFirstName(val);
                    clearFieldError("firstName");
                  }}
                  placeholder="Enter first name"
                  autoComplete="given-name"
                  icon={<User className="w-4 h-4" />}
                  error={errors.firstName}
                />

                <AuthInputField
                  id="user-last-name"
                  label="Last Name"
                  required
                  value={formLastName}
                  disabled={isSaving}
                  onChange={(val) => {
                    setFormLastName(val);
                    clearFieldError("lastName");
                  }}
                  placeholder="Enter last name"
                  autoComplete="family-name"
                  icon={<User className="w-4 h-4" />}
                  error={errors.lastName}
                />
              </div>

              {/* 1. Email Address* & 2. Alternative Email */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <AuthInputField
                  id="user-email"
                  label="Email Address"
                  required
                  type="email"
                  value={formEmail}
                  readOnly={!!editingUser}
                  disabled={isSaving}
                  onChange={(val) => {
                    setFormEmail(val);
                    clearFieldError("email");
                  }}
                  placeholder="name@srmtech.com"
                  autoComplete="email"
                  icon={<Mail className="w-4 h-4" />}
                  hint={editingUser ? "Official email cannot be modified." : undefined}
                  error={errors.email}
                />

                <AuthInputField
                  id="user-alt-email"
                  label="Alternative Email"
                  type="email"
                  value={formAltEmail}
                  disabled={isSaving}
                  onChange={(val) => {
                    setFormAltEmail(val);
                    clearFieldError("alternativeEmail");
                  }}
                  placeholder="Optional backup email"
                  autoComplete="email"
                  icon={<Mail className="w-4 h-4" />}
                  error={errors.alternativeEmail}
                />
              </div>

              {/* 3. Phone Number* & 4. Alternative Phone Number */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <AuthPhoneField
                  id="user-phone"
                  label="Phone Number"
                  required
                  value={formPhoneNo}
                  disabled={isSaving}
                  onChange={(val) => {
                    setFormPhoneNo(val);
                    clearFieldError("phoneNo");
                  }}
                  error={errors.phoneNo}
                />

                <AuthPhoneField
                  id="user-alt-phone"
                  label="Alternative Phone Number"
                  value={formAltPhoneNo}
                  disabled={isSaving}
                  onChange={(val) => {
                    setFormAltPhoneNo(val);
                    clearFieldError("alternativePhoneNo");
                  }}
                  placeholder="Optional 10-digit number"
                  error={errors.alternativePhoneNo}
                />
              </div>

              {/* Designation */}
              <AuthInputField
                id="user-designation"
                label="Designation"
                required
                value={formDesignation}
                disabled={isSaving}
                onChange={(val) => {
                  setFormDesignation(val);
                  clearFieldError("designation");
                }}
                placeholder="e.g. Senior Project Engineer"
                autoComplete="organization-title"
                icon={<Briefcase className="w-4 h-4" />}
                error={errors.designation}
              />

              {/* Group (Dynamic Tenant API) */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <FieldLabel
                    htmlFor="user-group-select"
                    required
                    className="text-xs font-semibold text-slate-700 mb-0"
                  >
                    Group
                  </FieldLabel>
                  {isTenantsLoading && (
                    <span className="text-[10px] text-blue-600 flex items-center gap-1 font-normal">
                      <i className="fa-solid fa-circle-notch fa-spin"></i> Loading groups...
                    </span>
                  )}
                  {tenantsError && (
                    <span className="text-[10px] text-rose-600 font-normal">{tenantsError}</span>
                  )}
                </div>
                <select
                  id="user-group-select"
                  value={formVertical}
                  disabled={isSaving}
                  onChange={(e) => {
                    setFormVertical(e.target.value);
                    clearFieldError("vertical");
                  }}
                  className={cn(
                    "w-full py-2.5 px-3 text-sm rounded-xl border bg-slate-50/60 text-slate-900 focus:bg-white focus:outline-none focus:ring-2 transition-all disabled:opacity-60 disabled:cursor-not-allowed",
                    errors.vertical
                      ? "border-rose-300 focus:ring-rose-200 focus:border-rose-500"
                      : "border-slate-200 focus:ring-[#008744]/15 focus:border-[#008744]"
                  )}
                >
                  <option value="">Select</option>
                  {tenantsList.length > 0
                    ? tenantsList.map((t) => (
                      <option key={t.TenantID} value={t.TenantName}>
                        {t.TenantName}
                      </option>
                    ))
                    : VERTICALS.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  {editingUser &&
                    formVertical &&
                    !tenantsList.some((t) => t.TenantName === formVertical) &&
                    !VERTICALS.includes(formVertical) && (
                      <option value={formVertical}>{formVertical}</option>
                    )}
                </select>
                {errors.vertical && <p className="text-[11px] text-rose-600 mt-1 font-medium">{errors.vertical}</p>}
              </div>

              {/* Security Role & Account Status */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Security Role (Dynamic Roles API) */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <FieldLabel
                      htmlFor="user-role-select"
                      required
                      className="text-xs font-semibold text-slate-700 mb-0"
                    >
                      Security Role
                    </FieldLabel>
                    {isRolesLoading && (
                      <span className="text-[10px] text-blue-600 flex items-center gap-1 font-normal">
                        <i className="fa-solid fa-circle-notch fa-spin"></i> Loading roles...
                      </span>
                    )}
                    {rolesError && (
                      <span className="text-[10px] text-rose-600 font-normal">{rolesError}</span>
                    )}
                  </div>
                  <select
                    id="user-role-select"
                    value={formRole}
                    disabled={isSaving}
                    onChange={(e) => {
                      setFormRole(e.target.value as "admin" | "user" | "");
                      clearFieldError("role");
                    }}
                    className={cn(
                      "w-full py-2.5 px-3 text-sm rounded-xl border bg-slate-50/60 text-slate-900 focus:bg-white focus:outline-none focus:ring-2 transition-all disabled:opacity-60 disabled:cursor-not-allowed",
                      errors.role
                        ? "border-rose-300 focus:ring-rose-200 focus:border-rose-500"
                        : "border-slate-200 focus:ring-[#008744]/15 focus:border-[#008744]"
                    )}
                  >
                    <option value="">Select</option>
                    {rolesList.length > 0
                      ? rolesList.map((r) => {
                        const val = r.RoleName.toLowerCase() === "admin" ? "admin" : "user";
                        return (
                          <option key={r.RoleID} value={val}>
                            {r.RoleName}
                          </option>
                        );
                      })
                      : ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r === "admin" ? "Admin" : "User"}
                        </option>
                      ))}
                  </select>
                  {errors.role && (
                    <p className="text-[11px] text-rose-600 mt-1 font-medium">{errors.role}</p>
                  )}
                </div>

                {/* Account Status */}
                <div>
                  <FieldLabel
                    htmlFor="user-status-select"
                    required
                    className="text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Account Status
                  </FieldLabel>
                  <select
                    id="user-status-select"
                    value={formActive}
                    disabled={isSaving}
                    onChange={(e) => {
                      setFormActive(e.target.value as "Active" | "Inactive" | "");
                      clearFieldError("active");
                    }}
                    className={cn(
                      "w-full py-2.5 px-3 text-sm rounded-xl border bg-slate-50/60 text-slate-900 focus:bg-white focus:outline-none focus:ring-2 transition-all disabled:opacity-60 disabled:cursor-not-allowed",
                      errors.active
                        ? "border-rose-300 focus:ring-rose-200 focus:border-rose-500"
                        : "border-slate-200 focus:ring-[#008744]/15 focus:border-[#008744]"
                    )}
                  >
                    <option value="">Select</option>
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                  {errors.active && <p className="text-[11px] text-rose-600 mt-1 font-medium">{errors.active}</p>}
                </div>
              </div>

              {/* 5. Password* & 6. Confirm Password* */}
              <div className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <AuthPasswordField
                    id="user-password"
                    label={editingUser ? "Reset Password" : "Password"}
                    required={!editingUser}
                    value={formPassword}
                    disabled={isSaving}
                    onChange={(val) => {
                      setFormPassword(val);
                      clearFieldError("password");
                    }}
                    showPassword={showPassword}
                    onToggleShow={() => setShowPassword((prev) => !prev)}
                    placeholder={
                      editingUser
                        ? "Leave blank to preserve current password"
                        : "Create a password"
                    }
                    autoComplete="new-password"
                    error={errors.password}
                  />

                  <AuthPasswordField
                    id="user-confirm-password"
                    label="Confirm Password"
                    required={!editingUser || Boolean(formPassword)}
                    value={formConfirmPassword}
                    disabled={isSaving}
                    onChange={(val) => {
                      setFormConfirmPassword(val);
                      clearFieldError("confirmPassword");
                    }}
                    showPassword={showConfirmPassword}
                    onToggleShow={() => setShowConfirmPassword((prev) => !prev)}
                    placeholder="Re-enter password"
                    autoComplete="new-password"
                    error={errors.confirmPassword}
                  />
                </div>
                {(!editingUser || formPassword.length > 0) && (
                  <PasswordStrengthChecklist password={formPassword} />
                )}
              </div>

              {/* Actions Footer */}
              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 rounded-lg bg-[#08805e] hover:bg-[#06684c] text-white text-xs font-semibold shadow-xs transition cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                >
                  {isSaving && <i className="fa-solid fa-circle-notch fa-spin"></i>}
                  {editingUser
                    ? isSaving
                      ? "Saving..."
                      : "Save Changes"
                    : isSaving
                      ? "Creating..."
                      : "Create User"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default RoleAccessLevels;
