import React, { useState, useMemo, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import type { ColumnDef } from "@tanstack/react-table";
import { UserCheck, Eye, RefreshCw } from "lucide-react";
import type Nomination from "@/dataTypes/nomination";
import { DataTable } from "@/common/Datatable";
import { Pagination } from "@/common/Pagination";
import { TableSearch } from "@/common/TableSearch";
import { TableToolbarActions } from "@/common/TableToolbarActions";
import { ActionMenu } from "@/common/ActionMenu";
import { DatePicker } from "@/components/ui/date-picker";
import { exportToCsv, formatDateDDMMYYYY, parseDate } from "@/lib/utils";
import { toast } from "@/components/ui/sonner";
import { renderStatusBadge } from "@/components/shared/StatusBadge";
import {
  fetchApprovalUsers,
  fetchDropdown,
  mapRequestListItem,
  parseApiResponse,
  type DropdownItem,
  type RequestListItem,
} from "@/services/servicesApi";
import { REQUEST_PARTICIPANT_ROLE_IDS } from "@/constants/requestActionConstants";
import { useAuthStore } from "@/store/useAuthStore";

const formatDate = (s?: string | number) => {
  return formatDateDDMMYYYY(s);
};

const getDaysLeft = (deadlineStr?: string) => {
  const targetDate = parseDate(deadlineStr);
  if (!targetDate) return null;
  targetDate.setHours(0, 0, 0, 0);
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return Math.round((targetDate.getTime() - now.getTime()) / 864e5);
};

const ApprovalComponent: React.FC = () => {
  const [approvalData, setApprovalData] = useState<Nomination[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [statusOptions, setStatusOptions] = useState<DropdownItem[]>([]);
  const [categoryOptions, setCategoryOptions] = useState<DropdownItem[]>([]);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("awaiting");
  const [typeFilter, setTypeFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
  const [draftStatus, setDraftStatus] = useState("awaiting");
  const [draftType, setDraftType] = useState("");
  const [draftFromDate, setDraftFromDate] = useState("");
  const [draftToDate, setDraftToDate] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const navigate = useNavigate();
  const authUserId = useAuthStore((state) => state.userId);

  const handleOpenDetails = useCallback((r: Nomination) => {
    const targetId = r.RequestID || r.id;
    navigate(`/approvals/${targetId}`);
  }, [navigate]);

  // Load dropdowns dynamically from backend
  useEffect(() => {
    let isMounted = true;
    const loadDropdowns = async () => {
      try {
        const [statusRes, catRes] = await Promise.all([
          fetchDropdown({ dropDownID: 1 }),
          fetchDropdown({ dropDownID: 2 }),
        ]);
        if (isMounted) {
          setStatusOptions(parseApiResponse<DropdownItem>(statusRes));
          setCategoryOptions(parseApiResponse<DropdownItem>(catRes));
        }
      } catch (err) {
        console.error("Failed to load dropdown options:", err);
      }
    };

    loadDropdowns();
    return () => {
      isMounted = false;
    };
  }, []);

  // Fetch approval users list from backend API
  const loadApprovals = useCallback(async () => {
    const userID = Number(authUserId);
    if (!Number.isInteger(userID) || userID <= 0) {
      setIsLoading(false);
      setApprovalData([]);
      return;
    }

    try {
      setIsLoading(true);

      const response = await fetchApprovalUsers(userID, {
        pageNo: 1,
        recordCount: 1000,
      });

      const apiData = parseApiResponse<RequestListItem>(response);
      const mappedData: Nomination[] = apiData.map(mapRequestListItem);

      setApprovalData(mappedData);
    } catch (error) {
      console.error("Fetch Approval Users Error:", error);
      toast.error("Unable to fetch approval requests.");
      setApprovalData([]);
    } finally {
      setIsLoading(false);
    }
  }, [authUserId]);

  useEffect(() => {
    if (authUserId && authUserId > 0) {
      loadApprovals();
    } else {
      setApprovalData([]);
      setIsLoading(false);
    }

    const handleUpdate = () => {
      loadApprovals();
    };

    window.addEventListener("easyapprove_nominations_updated", handleUpdate);
    window.addEventListener("storage", handleUpdate);
    return () => {
      window.removeEventListener("easyapprove_nominations_updated", handleUpdate);
      window.removeEventListener("storage", handleUpdate);
    };
  }, [authUserId, loadApprovals]);

  // Filter nominations based on search, status, category, and date range
  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const fromD = parseDate(fromDate);
    const toD = parseDate(toDate);
    const fromTime = fromD ? fromD.getTime() : 0;
    const toTime = toD ? toD.getTime() + 864e5 - 1 : 0;

    return approvalData.filter((r) => {
      // 1. Status Filter
      if (statusFilter === "awaiting") {
        const s = (r.status || "").toLowerCase();
        const active =
          s.includes("pending") ||
          s.includes("review") ||
          s.includes("re-assign") ||
          s.includes("modification") ||
          s.includes("clarif");
        if (!active) return false;
      } else if (statusFilter) {
        if ((r.status || "").toLowerCase() !== statusFilter.toLowerCase()) return false;
      }

      // 2. Type / Category Filter
      if (typeFilter) {
        const itemType = (r.type || r.category || "").toLowerCase();
        if (!itemType.includes(typeFilter.toLowerCase())) return false;
      }

      // 3. Date range filtering
      if (fromTime || toTime) {
        const itemDateStr = r.createdAt || r.submittedDate || r.deadline || "";
        const itemD = parseDate(itemDateStr);
        if (itemD) {
          const itemTime = itemD.getTime();
          if (fromTime && itemTime < fromTime) return false;
          if (toTime && itemTime > toTime) return false;
        }
      }

      // 4. Search Query
      if (q) {
        const num = (r.number || r.id || "").toLowerCase();
        const title = (r.title || "").toLowerCase();
        const requester = (r.requesterName || r.nominee || "").toLowerCase();
        const requesterEmail = (r.requesterEmail || r.nomineeEmail || "").toLowerCase();
        const approver = (r.approverName || r.assignedEmployee || "").toLowerCase();
        const approverEmail = (r.approverEmail || r.managerEmail || "").toLowerCase();
        return (
          num.includes(q) ||
          title.includes(q) ||
          requester.includes(q) ||
          requesterEmail.includes(q) ||
          approver.includes(q) ||
          approverEmail.includes(q)
        );
      }

      return true;
    });
  }, [approvalData, search, statusFilter, typeFilter, fromDate, toDate]);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter, typeFilter, fromDate, toDate]);

  const hasActiveFilters =
    statusFilter !== "awaiting" ||
    typeFilter !== "" ||
    Boolean(fromDate) ||
    Boolean(toDate);

  const activeFilterCount =
    (statusFilter !== "awaiting" ? 1 : 0) +
    (typeFilter !== "" ? 1 : 0) +
    (fromDate || toDate ? 1 : 0);

  const handleOpenFilterPanel = () => {
    setDraftStatus(statusFilter);
    setDraftType(typeFilter);
    setDraftFromDate(fromDate);
    setDraftToDate(toDate);
    setIsFilterPanelOpen(true);
  };

  const handleApplyFilters = () => {
    setStatusFilter(draftStatus);
    setTypeFilter(draftType);
    setFromDate(draftFromDate);
    setToDate(draftToDate);
    setCurrentPage(1);
    setIsFilterPanelOpen(false);
    toast.success("Filters applied successfully.");
  };

  const handleResetFilters = () => {
    setDraftStatus("awaiting");
    setDraftType("");
    setDraftFromDate("");
    setDraftToDate("");
    setStatusFilter("awaiting");
    setTypeFilter("");
    setFromDate("");
    setToDate("");
    setCurrentPage(1);
    setIsFilterPanelOpen(false);
    toast.info("Filters cleared.");
  };

  const filterPanelContent = (
    <div className="space-y-5 text-xs">
      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
          Approval Status
        </label>
        <select
          id="appr-status"
          className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-700 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 transition"
          value={draftStatus}
          onChange={(e) => setDraftStatus(e.target.value)}
        >
          <option value="awaiting">Active Backlog (Awaiting Action)</option>
          <option value="">Select Status</option>
          {statusOptions.map((s) => (
            <option key={s.ID} value={s.Name}>
              {s.Name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
          Approval Category
        </label>
        <select
          id="appr-type"
          className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-700 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 transition"
          value={draftType}
          onChange={(e) => setDraftType(e.target.value)}
        >
          <option value="">Select Category</option>
          {categoryOptions.map((t) => (
            <option key={t.ID} value={t.Name}>
              {t.Name}
            </option>
          ))}
        </select>
      </div>

      <div className="pt-2 border-t border-slate-100">
        <label className="block text-xs font-semibold text-slate-700 mb-2">
          Submission Date Range
        </label>
        <div className="space-y-3">
          <div>
            <span className="text-[11px] text-slate-500 font-medium block mb-1">From Date</span>
            <DatePicker
              value={draftFromDate}
              onChange={setDraftFromDate}
              placeholder="Select start date"
              allowClear
            />
          </div>
          <div>
            <span className="text-[11px] text-slate-500 font-medium block mb-1">To Date</span>
            <DatePicker
              value={draftToDate}
              onChange={setDraftToDate}
              placeholder="Select end date"
              allowClear
              minDate={draftFromDate}
            />
          </div>
        </div>
      </div>
    </div>
  );

  const handleExport = () => {
    const exportData = filteredRows.map((r) => ({
      "ID": r.number || "",
      "Title": r.title,
      "Type": r.type || r.category || "",
      "Requester Org": r.department || "",
      "Requested By": r.requesterName || "",
      "Approver": r.approverName || "",
      "Submission Date": formatDate(r.createdAt || r.submittedDate),
      "Deadline": r.deadline || "",
      "Status": r.status,
    }));
    exportToCsv(exportData, "approvals-list.csv");
    toast.success("Approvals exported to CSV successfully.");
  };

  // TanStack columns matching exact required column order:
  // ID -> Title -> Type -> Requester Org -> Requested By -> Approver -> Submission Date -> Deadline -> Status -> Actions
  const columns = useMemo<ColumnDef<Nomination>[]>(
    () => [
      {
        accessorKey: "number",
        header: "ID",
        cell: ({ row }) => {
          const r = row.original;
          const isCcUser = r.RequestParticipantRoleID === REQUEST_PARTICIPANT_ROLE_IDS.CC_USER;
          return (
            <button
              type="button"
              className="link mono font-semibold text-blue-600 hover:text-blue-800 cursor-pointer"
              onClick={() => handleOpenDetails(r)}
              title="View complete details"
            >
              {r.number || ""}    <span>
                {isCcUser && (
                  <span
                    className="inline-flex items-center ms-2 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide bg-emerald-600 hover:bg-emerald-700 text-white border border-slate-200 shrink-0"
                    title={r.RequestParticipantRole || "CC User"}
                  >
                    Info
                  </span>
                )}
              </span>
            </button>


          );
        },
      },
      {
        accessorKey: "title",
        header: "Title",
        cell: ({ row }) => {
          const r = row.original;

          return (
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className="font-semibold text-slate-800 truncate"
                title={r.title}
              >
                {r.title}
              </span>

            </div>
          );
        },
      },
      {
        accessorKey: "type",
        header: "Type",
        cell: ({ row }) => {
          const r = row.original;
          return (
            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-700">
              {r.type || r.category || ""}
            </span>
          );
        },
      },
      {
        id: "requesterOrg",
        header: "Requester Org",
        cell: ({ row }) => {
          const r = row.original;
          return (
            <span className="text-xs text-slate-700 font-medium">
              {r.department || ""}
            </span>
          );
        },
      },
      {
        id: "requestedBy",
        header: "Requested By",
        cell: ({ row }) => {
          const r = row.original;
          return (
            <div className="font-medium text-slate-800">
              {r.requesterName || ""}
            </div>
          );
        },
      },
      {
        id: "approver",
        header: "Approver",
        cell: ({ row }) => {
          const r = row.original;
          return (
            <div className="font-medium text-slate-800">
              {r.approverName || ""}
            </div>
          );
        },
      },
      {
        accessorKey: "submittedDate",
        header: "Submission Date",
        cell: ({ row }) => {
          const r = row.original;
          return (
            <span className="text-xs text-slate-600 font-mono">
              {formatDate(r.createdAt || r.submittedDate)}
            </span>
          );
        },
      },
      {
        accessorKey: "deadline",
        header: "Deadline",
        cell: ({ row }) => {
          const r = row.original;
          const days = getDaysLeft(r.deadline);
          const isOverdue = days !== null && days < 0;
          const isDueSoon = days !== null && days >= 0 && days <= 2;
          return (
            <div>
              <span
                className={`text-xs font-mono ${isOverdue
                  ? "text-rose-600 font-semibold"
                  : isDueSoon
                    ? "text-amber-700 font-semibold"
                    : "text-slate-600"
                  }`}
              >
                {r.deadline || ""}
              </span>
              {isOverdue && (
                <div className="mt-1">
                  <span className="chip chip-danger !text-[11px]">
                    <i className="fa-solid fa-triangle-exclamation text-[10px]"></i>{" "}
                    Overdue by {Math.abs(days)} d
                  </span>
                </div>
              )}
              {!isOverdue && isDueSoon && (
                <div className="mt-1">
                  <span className="chip chip-warn !text-[11px]">
                    <i className="fa-solid fa-clock text-[10px]"></i>{" "}
                    {days === 0
                      ? "Due today"
                      : days === 1
                        ? "Due tomorrow"
                        : `Due in ${days} d`}
                  </span>
                </div>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => row.original.status ? renderStatusBadge(row.original) : null,
      },
      {
        id: "actions",
        header: "Actions",
        cell: ({ row }) => {
          const r = row.original;
          return (
            <div className="flex items-center justify-center w-full">
              <ActionMenu
                item={r}
                actions={[
                  {
                    label: "View",
                    icon: <Eye className="w-4 h-4 text-blue-600 mr-2" />,
                    onClick: () => handleOpenDetails(r),
                  },
                ]}
              />
            </div>
          );
        },
      },
    ],
    [handleOpenDetails]
  );

  // Paginated slice for the table
  const startIdx = (currentPage - 1) * pageSize;
  const endIdx = startIdx + pageSize;
  const currentRows = filteredRows.slice(startIdx, endIdx);

  return (
    <div className="p-3.5 sm:p-5 md:p-6 space-y-5">
      {/* Main Card with Table and Filter Header */}
      <section className="card bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        {/* Top Header */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
          {/* Left: Icon Badge + Title + Subtitle */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100/60 shadow-xs">
              <UserCheck className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
                  Approval List
                </h2>
                <button
                  type="button"
                  onClick={() => loadApprovals()}
                  className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
                  title="Refresh approval list"
                  aria-label="Refresh approval list"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin text-blue-600" : ""}`} />
                </button>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Review and manage workflow governance records
              </p>
            </div>
          </div>

          {/* Right: Search, Date Range, Filter/Actions Sliders, Add Button */}
          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            <div className="w-full sm:w-64 md:w-72">
              <TableSearch
                value={search}
                onChange={setSearch}
                placeholder="Search Request / ID / Requester"
                allowClear
              />
            </div>

            <TableToolbarActions
              isFilterOpen={isFilterPanelOpen}
              onOpenFilter={handleOpenFilterPanel}
              onCloseFilter={() => setIsFilterPanelOpen(false)}
              onApplyFilters={handleApplyFilters}
              onClearFilters={handleResetFilters}
              filterPanelTitle="Filter Approvals"
              filterPanelContent={filterPanelContent}
              hasActiveFilters={hasActiveFilters}
              activeFilterCount={activeFilterCount}
              onExport={handleExport}
              exportTitle="Export Approvals CSV"
              onPrint={() => window.print()}
              onAdd={() => navigate("/create-request")}
              addTitle="Create Request"
              showFilterAction={false}
            />
          </div>
        </div>

        {/* Existing React DataTable Component */}
        {/* <DataTable
          columns={columns}
          data={currentRows}
          isLoading={isLoading}
          skeletonRows={pageSize || 10}
          emptyMessage={
            isLoading
              ? "Loading approval requests from server..."
              : "No requests match the selected filters."
          }
          tableClassName="tbl"
          headerClassName="bg-[#0B132B]"
          headCellClassName="text-xs font-semibold text-white tracking-normal py-3.5 px-4"
          cellClassName="py-3.5 px-4 text-xs border-b border-slate-100"
          rowClassName="hover:bg-slate-50/80 transition"
        /> */}
        <DataTable
          columns={columns}
          data={currentRows}
          isLoading={isLoading}
          skeletonRows={pageSize || 10}
          emptyMessage={
            isLoading
              ? "Loading approval requests from server..."
              : "No requests match the selected filters."
          }
          tableClassName="tbl"
          headerClassName="bg-[#0B132B]"
          headCellClassName="text-xs font-semibold text-white tracking-normal py-3.5 px-4"
          cellClassName="py-3.5 px-4 text-xs border-b border-slate-100"
          rowClassName={(row: Nomination) =>
            row.RequestParticipantRoleID === REQUEST_PARTICIPANT_ROLE_IDS.CC_USER
              ? "bg-amber-50/70 hover:bg-amber-100/70 transition"
              : "hover:bg-slate-50/80 transition"
          }
        />
        {/* Existing React Pagination Component */}
        {filteredRows.length > 0 && (
          <div className="p-4 border-t border-slate-100">
            <Pagination
              currentPage={currentPage}
              pageSize={pageSize}
              totalRecords={filteredRows.length}
              onPageChange={setCurrentPage}
              onPageSizeChange={setPageSize}
              pageSizeOptions={[10, 25, 50, 100]}
            />
          </div>
        )}
      </section>
    </div>
  );
};

export default ApprovalComponent;
