import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ColumnDef, VisibilityState } from "@tanstack/react-table";
import {
  AlertCircle,
  Filter,
  Plus,
  RefreshCw,
  Users,
} from "lucide-react";
import { isCancel } from "axios";
import { ActionMenu } from "@/common/ActionMenu";
import { ShowHideColumns } from "@/common/Column";
import { DataTable } from "@/common/Datatable";
import { DeleteConfirmationDialog } from "@/common/DeleteConfirmationDialog";
import { Pagination } from "@/common/Pagination";
import { Status } from "@/common/Status";
import { TableSearch } from "@/common/TableSearch";
import { toast } from "@/components/ui/sonner";
import { DEFAULT_TENANT_ID } from "@/constants/requestActionConstants";
import { useDebouncedSearch } from "@/hooks/useDebouncedSearch";
import {
  EMPTY_USER_FILTERS,
  type UserFilterValues,
  type UserRecord,
} from "@/mocks/users.mock";
import {
  extractApiTotalCount,
  fetchPulsePointUsers,
  fetchUserRoleMaster,
  savePulsePointUser,
  type PulsePointUserApiRecord,
} from "@/services/servicesApi";
import { useAuthStore } from "@/store/useAuthStore";
import UserFilterPanel from "./UserFilterPanel";
import UserFormPanel, { type UserDropdownOption } from "./UserFormPanel";

const USER_PAGE_SIZES = [5, 10, 20, 30];

const mapUserApiRecord = (item: PulsePointUserApiRecord): UserRecord => {
  const firstName = String(item.FIrstName ?? item.FirstName ?? "").trim();
  const lastName = String(item.LastName ?? "").trim();
  const userName = [firstName, lastName].filter(Boolean).join(" ") || "-";
  const isActive =
    item.Active === true ||
    String(item.Status ?? "").trim().toLowerCase() === "active";

  const cats = item.UserTicketCat ?? [];
  return {
    userId: Number(item.UserID ?? 0),
    userName,
    firstName,
    lastName,
    email: String(item.Email ?? "").trim(),
    department: String(item.TenantName ?? "").trim() || "-",
    designation: "",
    phoneNo: String(item.PhoneNo ?? "").trim(),
    whatsappNo: String(item.WhatsappNo ?? "").trim(),
    role: String(item.RoleName ?? "").trim() || "-",
    roleId: item.RoleID != null ? Number(item.RoleID) : undefined,
    tenantId: item.TenantID != null ? Number(item.TenantID) : undefined,
    ticketCategoryIds: cats.map((c) => String(c.TicketCatID)),
    ticketCategoryNames: cats
      .map((c) => String(c.TicketCat ?? "").trim())
      .filter(Boolean),
    status: isActive ? "Active" : "Inactive",
  };
};

const UsersTable: React.FC = () => {
  const storeTenantId = useAuthStore((state) => state.tenantId);
  const authUserId = useAuthStore((state) => state.userId) ?? 1;
  const tenantId =
    storeTenantId != null && Number.isInteger(storeTenantId) && storeTenantId > 0
      ? storeTenantId
      : DEFAULT_TENANT_ID;

  const [users, setUsers] = useState<UserRecord[]>([]);
  const [totalRecords, setTotalRecords] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [roleOptions, setRoleOptions] = useState<UserDropdownOption[]>([]);
  const [tenantOptions, setTenantOptions] = useState<UserDropdownOption[]>([]);

  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});

  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [draftFilters, setDraftFilters] =
    useState<UserFilterValues>(EMPTY_USER_FILTERS);
  const [appliedFilters, setAppliedFilters] =
    useState<UserFilterValues>(EMPTY_USER_FILTERS);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserRecord | null>(null);
  const [deletingUser, setDeletingUser] = useState<UserRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const listAbortRef = useRef<AbortController | null>(null);

  const resetPage = useCallback(() => setCurrentPage(1), []);
  const debouncedSearch = useDebouncedSearch(search, resetPage, 300);

  // Load Roles and Tenants master data
  useEffect(() => {
    const controller = new AbortController();

    const loadMaster = async () => {
      try {
        const master = await fetchUserRoleMaster(
          { tenantId, recordType: 1, referenceId: 0 },
          controller.signal
        );
        if (controller.signal.aborted) return;

        setRoleOptions(
          (master.Roles ?? [])
            .filter((item) => item.Id && item.Id !== "0" && item.Value)
            .map((item) => ({ id: item.Id.trim(), name: item.Value.trim() }))
        );

        setTenantOptions(
          (master.UserTenant ?? [])
            .filter((item) => item.Id && item.Id !== "0" && item.Value)
            .map((item) => ({ id: item.Id.trim(), name: item.Value.trim() }))
        );
      } catch (error) {
        if (isCancel(error) || controller.signal.aborted) return;
        console.error("Failed to load user role master:", error);
      }
    };

    void loadMaster();
    return () => controller.abort();
  }, [tenantId]);

  const loadUsers = useCallback(async () => {
    listAbortRef.current?.abort();
    const controller = new AbortController();
    listAbortRef.current = controller;

    setIsLoading(true);
    setErrorMessage(null);

    const parsedRoleId = Number(appliedFilters.role);

    try {
      const apiRows = await fetchPulsePointUsers(
        {
          // TenantID=1 (Group/Super Admin) sees all users when tenantId is omitted
          ...(tenantId !== 1 ? { tenantId } : {}),
          searchText: debouncedSearch.trim() || undefined,
          firstName: appliedFilters.firstName.trim() || undefined,
          lastName: appliedFilters.lastName.trim() || undefined,
          email: appliedFilters.email.trim() || undefined,
          roleId:
            appliedFilters.role && Number.isInteger(parsedRoleId) && parsedRoleId > 0
              ? parsedRoleId
              : undefined,
          pageNo: currentPage,
          recordCount: pageSize,
        },
        controller.signal
      );

      if (controller.signal.aborted) return;

      const mapped = apiRows.map(mapUserApiRecord);
      const total = extractApiTotalCount(apiRows, mapped.length);

      setUsers(mapped);
      setTotalRecords(total);
    } catch (error) {
      if (isCancel(error) || controller.signal.aborted) return;
      const msg =
        error instanceof Error && error.message.trim()
          ? error.message
          : "Unable to load users.";
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      if (!controller.signal.aborted) {
        setIsLoading(false);
      }
    }
  }, [tenantId, debouncedSearch, appliedFilters, currentPage, pageSize]);

  useEffect(() => {
    void loadUsers();
    return () => {
      listAbortRef.current?.abort();
    };
  }, [loadUsers]);

  const activeFilterCount =
    (appliedFilters.firstName.trim() ? 1 : 0) +
    (appliedFilters.lastName.trim() ? 1 : 0) +
    (appliedFilters.email.trim() ? 1 : 0) +
    (appliedFilters.role.trim() ? 1 : 0);

  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const handleOpenAddUser = () => {
    setEditingUser(null);
    setIsFormOpen(true);
  };

  const handleEditUser = useCallback((user: UserRecord) => {
    setEditingUser(user);
    setIsFormOpen(true);
  }, []);

  const handleConfirmDelete = async () => {
    if (!deletingUser || isDeleting) return;

    setIsDeleting(true);
    try {
      const res = await savePulsePointUser({
        UserID: deletingUser.userId,
        RecordType: 3,
        Active: false,
        UpdatedBy: authUserId,
      });

      if (res <= 0) {
        toast.error("Unable to delete user. Please try again.");
        return;
      }

      toast.success("User deleted successfully.");
      setDeletingUser(null);
      void loadUsers();
    } catch (error) {
      const msg =
        error instanceof Error && error.message.trim()
          ? error.message
          : "Error occurred while deleting user.";
      toast.error(msg);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleOpenFilter = () => {
    setDraftFilters(appliedFilters);
    setIsFilterOpen(true);
  };

  const handleSearchFilters = () => {
    setAppliedFilters({
      firstName: draftFilters.firstName.trim(),
      lastName: draftFilters.lastName.trim(),
      email: draftFilters.email.trim(),
      role: draftFilters.role,
    });
    setCurrentPage(1);
    setIsFilterOpen(false);
  };

  const columns = useMemo<ColumnDef<UserRecord>[]>(
    () => [
      {
        accessorKey: "userId",
        header: "User ID",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-700 whitespace-nowrap">
            {row.original.userId}
          </span>
        ),
      },
      {
        accessorKey: "userName",
        header: "User Name",
        cell: ({ row }) => (
          <span
            title={row.original.userName}
            className="text-xs font-medium text-slate-800 whitespace-nowrap block max-w-[190px] truncate"
          >
            {row.original.userName}
          </span>
        ),
      },
      {
        accessorKey: "email",
        header: "Email",
        cell: ({ row }) => (
          <span
            title={row.original.email}
            className="text-xs text-slate-700 whitespace-nowrap block max-w-[230px] truncate"
          >
            {row.original.email}
          </span>
        ),
      },
      {
        accessorKey: "department",
        header: "Department",
        cell: ({ row }) => (
          <span
            title={row.original.department}
            className="text-xs text-slate-700 whitespace-nowrap block max-w-[210px] truncate"
          >
            {row.original.department}
          </span>
        ),
      },
      {
        accessorKey: "role",
        header: "Role",
        cell: ({ row }) => (
          <span className="text-xs text-slate-700 whitespace-nowrap">
            {row.original.role}
          </span>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => <Status status={row.original.status} size="sm" />,
      },
      {
        id: "actions",
        header: "Actions",
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => (
          <ActionMenu
            item={row.original}
            onEdit={handleEditUser}
            onDelete={(user) => setDeletingUser(user)}
          />
        ),
      },
    ],
    [handleEditUser]
  );

  return (
    <section className="card bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
      {/* Top Header */}
      <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0 xl:shrink-0">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100/60 shadow-xs">
            <Users className="w-5 h-5 text-blue-600" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
              User List
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full min-w-0 xl:w-auto xl:justify-end">
          <ShowHideColumns
            columns={columns}
            columnVisibility={columnVisibility}
            onColumnVisibilityChange={setColumnVisibility}
            mandatoryColumns={["actions"]}
          />

          <div className="w-full sm:w-60 md:w-64 min-w-0 flex-1 sm:flex-initial">
            <TableSearch
              value={search}
              onChange={setSearch}
              delay={0}
              placeholder="Search user name, email, department..."
              allowClear
            />
          </div>

          <button
            type="button"
            onClick={handleOpenFilter}
            className={`h-9 px-3 flex items-center gap-1.5 border rounded-lg transition-all cursor-pointer shadow-xs text-xs font-medium shrink-0 ${
              activeFilterCount > 0
                ? "border-blue-500 bg-blue-50/80 text-blue-700 font-semibold"
                : "border-slate-200 bg-white hover:bg-slate-50 text-slate-600"
            }`}
            title="Filter Users"
            aria-label="Filter Users"
          >
            <Filter className="w-4 h-4" />
            {activeFilterCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-emerald-600 text-white text-[10px] font-bold">
                {activeFilterCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={handleOpenAddUser}
            className="h-9 px-3.5 inline-flex items-center gap-1.5 rounded-lg bg-[#08805e] hover:bg-[#066a4e] text-white font-semibold text-xs shadow-xs transition cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Add User</span>
          </button>
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="mx-4 sm:mx-5 mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 flex items-center justify-between gap-3"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </span>
          <button
            type="button"
            onClick={() => void loadUsers()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer transition shrink-0"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Retry</span>
          </button>
        </div>
      )}

      <div className="relative">
        <DataTable
          columns={columns}
          data={users}
          isLoading={isLoading}
          columnVisibility={columnVisibility}
          onColumnVisibilityChange={setColumnVisibility}
          stickyColumns={false}
          emptyMessage={
            isLoading
              ? "Loading users..."
              : debouncedSearch || activeFilterCount > 0
                ? "No matching users found."
                : "No users found."
          }
          tableClassName="tbl"
          headerClassName="bg-[#0B132B]"
          headCellClassName="text-xs font-semibold text-white tracking-normal py-3.5 px-4"
          cellClassName="py-3.5 px-4 text-xs border-b border-slate-100"
          rowClassName="hover:bg-slate-50/80 transition"
        />
      </div>

      {totalRecords > 0 && (
        <div className="p-4 border-t border-slate-100">
          <Pagination
            currentPage={safeCurrentPage}
            pageSize={pageSize}
            totalRecords={totalRecords}
            onPageChange={setCurrentPage}
            onPageSizeChange={(newSize) => {
              setPageSize(newSize);
              setCurrentPage(1);
            }}
            pageSizeOptions={USER_PAGE_SIZES}
          />
        </div>
      )}

      {/* Right-Side Filter Panel */}
      <UserFilterPanel
        isOpen={isFilterOpen}
        filters={draftFilters}
        roleOptions={roleOptions}
        onFiltersChange={setDraftFilters}
        onSearch={handleSearchFilters}
        onClose={() => setIsFilterOpen(false)}
      />

      {/* Add / Edit User Panel */}
      <UserFormPanel
        isOpen={isFormOpen}
        editingUser={editingUser}
        roleOptions={roleOptions}
        tenantOptions={tenantOptions}
        defaultTenantId={tenantId}
        onClose={() => {
          setIsFormOpen(false);
          setEditingUser(null);
        }}
        onSaved={() => {
          void loadUsers();
        }}
      />

      {/* Delete Confirmation Dialog */}
      <DeleteConfirmationDialog
        isOpen={Boolean(deletingUser)}
        onOpenChange={(open) => {
          if (!open && !isDeleting) setDeletingUser(null);
        }}
        onConfirm={() => void handleConfirmDelete()}
        title="Delete User"
        description="Are you sure you want to delete user"
        itemName={deletingUser?.userName || deletingUser?.email}
      />
    </section>
  );
};

export default UsersTable;
