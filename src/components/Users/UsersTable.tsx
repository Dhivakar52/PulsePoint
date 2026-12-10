import React, { useCallback, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { ColumnDef, VisibilityState } from "@tanstack/react-table";
import { ChevronRight, Filter, Plus, Users } from "lucide-react";
import { ActionMenu } from "@/common/ActionMenu";
import { ShowHideColumns } from "@/common/Column";
import { DataTable } from "@/common/Datatable";
import { DeleteConfirmationDialog } from "@/common/DeleteConfirmationDialog";
import { Pagination } from "@/common/Pagination";
import { Status } from "@/common/Status";
import { TableSearch } from "@/common/TableSearch";
import { toast } from "@/components/ui/sonner";
import { useDebouncedSearch } from "@/hooks/useDebouncedSearch";
import {
  EMPTY_USER_FILTERS,
  INITIAL_USER_RECORDS,
  filterUserRecords,
  type UserFilterValues,
  type UserRecord,
} from "@/mocks/users.mock";
import UserFilterPanel from "./UserFilterPanel";
import UserFormPanel, { type UserFormValues } from "./UserFormPanel";

const USER_PAGE_SIZES = [5, 10, 20, 30];

const UsersTable: React.FC = () => {
  const [users, setUsers] = useState<UserRecord[]>(INITIAL_USER_RECORDS);
  const [selectedUserIds, setSelectedUserIds] = useState<
    Record<number, boolean>
  >({});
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

  const resetPage = useCallback(() => setCurrentPage(1), []);
  const debouncedSearch = useDebouncedSearch(search, resetPage, 150);

  const activeFilterCount =
    (appliedFilters.firstName.trim() ? 1 : 0) +
    (appliedFilters.lastName.trim() ? 1 : 0) +
    (appliedFilters.email.trim() ? 1 : 0) +
    (appliedFilters.role.trim() ? 1 : 0);

  const filteredRecords = useMemo(
    () => filterUserRecords(users, debouncedSearch, appliedFilters),
    [users, debouncedSearch, appliedFilters]
  );

  const totalRecords = filteredRecords.length;
  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const paginatedRecords = useMemo(() => {
    const startIndex = (safeCurrentPage - 1) * pageSize;
    return filteredRecords.slice(startIndex, startIndex + pageSize);
  }, [filteredRecords, safeCurrentPage, pageSize]);

  const allVisibleSelected = useMemo(
    () =>
      paginatedRecords.length > 0 &&
      paginatedRecords.every((row) => Boolean(selectedUserIds[row.userId])),
    [paginatedRecords, selectedUserIds]
  );

  const handleToggleSelectAll = useCallback(() => {
    setSelectedUserIds((prev) => {
      const next = { ...prev };
      const shouldSelect = !paginatedRecords.every((row) =>
        Boolean(prev[row.userId])
      );
      paginatedRecords.forEach((row) => {
        next[row.userId] = shouldSelect;
      });
      return next;
    });
  }, [paginatedRecords]);

  const handleToggleSelectUser = useCallback((userId: number) => {
    setSelectedUserIds((prev) => ({
      ...prev,
      [userId]: !prev[userId],
    }));
  }, []);

  const handleOpenAddUser = () => {
    setEditingUser(null);
    setIsFormOpen(true);
  };

  const handleEditUser = useCallback((user: UserRecord) => {
    setEditingUser(user);
    setIsFormOpen(true);
  }, []);

  const handleSaveUser = (values: UserFormValues) => {
    const fullName = `${values.firstName} ${values.lastName}`.trim();

    if (editingUser) {
      setUsers((prev) =>
        prev.map((item) =>
          item.userId === editingUser.userId
            ? {
                ...item,
                userName: fullName,
                firstName: values.firstName,
                lastName: values.lastName,
                email: values.email,
                phoneNo: values.phoneNo,
                designation: values.designation,
                department: values.department,
                role: values.role,
                status: values.status,
              }
            : item
        )
      );
      toast.success("User updated successfully.");
      return;
    }

    const nextUserId =
      users.reduce((max, item) => Math.max(max, item.userId), 1000) + 1;

    const newUser: UserRecord = {
      userId: nextUserId,
      userName: fullName,
      firstName: values.firstName,
      lastName: values.lastName,
      email: values.email,
      phoneNo: values.phoneNo,
      designation: values.designation,
      department: values.department,
      role: values.role,
      status: values.status,
    };

    setUsers((prev) => [newUser, ...prev]);
    setCurrentPage(1);
    toast.success("User added successfully.");
  };

  const handleConfirmDelete = () => {
    if (!deletingUser) return;
    setUsers((prev) =>
      prev.filter((item) => item.userId !== deletingUser.userId)
    );
    setSelectedUserIds((prev) => {
      const next = { ...prev };
      delete next[deletingUser.userId];
      return next;
    });
    toast.success("User deleted successfully.");
    setDeletingUser(null);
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
        id: "select",
        header: () => (
          <input
            type="checkbox"
            checked={allVisibleSelected}
            onChange={handleToggleSelectAll}
            aria-label="Select all visible users"
            className="h-3.5 w-3.5 rounded border-slate-300 accent-[#08805e] cursor-pointer"
          />
        ),
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => (
          <input
            type="checkbox"
            checked={Boolean(selectedUserIds[row.original.userId])}
            onChange={() => handleToggleSelectUser(row.original.userId)}
            aria-label={`Select ${row.original.userName}`}
            className="h-3.5 w-3.5 rounded border-slate-300 accent-[#08805e] cursor-pointer"
          />
        ),
      },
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
    [
      allVisibleSelected,
      handleEditUser,
      handleToggleSelectAll,
      handleToggleSelectUser,
      selectedUserIds,
    ]
  );

  return (
    <section className="card bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
      {/* Top Header matching Ticket layout */}
      <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100/60 shadow-xs">
            <Users className="w-5 h-5 text-blue-600" />
          </div>
          <div className="min-w-0">
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-1.5 text-xs text-slate-500 mb-0.5"
            >
              <Link
                to="/dashboard"
                className="hover:text-slate-800 transition-colors"
              >
                Dashboard
              </Link>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>Settings</span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="font-medium text-slate-700">User List</span>
            </nav>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
              User List
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
          <ShowHideColumns
            columns={columns}
            columnVisibility={columnVisibility}
            onColumnVisibilityChange={setColumnVisibility}
            mandatoryColumns={["select", "actions"]}
          />

          <div className="w-full sm:w-64 md:w-72">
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

      <DataTable
        columns={columns}
        data={paginatedRecords}
        columnVisibility={columnVisibility}
        onColumnVisibilityChange={setColumnVisibility}
        stickyColumns={false}
        emptyMessage={
          debouncedSearch || activeFilterCount > 0
            ? "No matching users found."
            : "No users found."
        }
        tableClassName="tbl"
        headerClassName="bg-[#0B132B]"
        headCellClassName="text-xs font-semibold text-white tracking-normal py-3.5 px-4"
        cellClassName="py-3.5 px-4 text-xs border-b border-slate-100"
        rowClassName="hover:bg-slate-50/80 transition"
      />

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
        onFiltersChange={setDraftFilters}
        onSearch={handleSearchFilters}
        onClose={() => setIsFilterOpen(false)}
      />

      {/* Add / Edit User Panel */}
      <UserFormPanel
        isOpen={isFormOpen}
        editingUser={editingUser}
        onClose={() => {
          setIsFormOpen(false);
          setEditingUser(null);
        }}
        onSaveUser={handleSaveUser}
      />

      {/* Delete Confirmation Dialog */}
      <DeleteConfirmationDialog
        isOpen={Boolean(deletingUser)}
        onOpenChange={(open) => {
          if (!open) setDeletingUser(null);
        }}
        onConfirm={handleConfirmDelete}
        title="Delete User"
        description="Are you sure you want to delete user"
        itemName={deletingUser?.userName || deletingUser?.email}
      />
    </section>
  );
};

export default UsersTable;
