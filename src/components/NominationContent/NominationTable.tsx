import React, { useState, useMemo, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import type { ColumnDef } from "@tanstack/react-table";
import { UserCheck } from "lucide-react";
import type Nomination from "@/dataTypes/nomination";
import { nominationService } from "@/services/nominationService";
import { DataTable } from "@/common/Datatable";
import { Pagination } from "@/common/Pagination";
import { TableSearch } from "@/common/TableSearch";
import { ActionMenu } from "@/common/ActionMenu";
import { TableToolbarActions } from "@/common/TableToolbarActions";
import { DatePicker } from "@/components/ui/date-picker";
import { toast } from "@/components/ui/sonner";
import { renderStatusBadge } from "@/components/shared/StatusBadge";
import { exportToCsv, formatDateDDMMYYYY, parseDate } from "@/lib/utils";
import {
  extractApiTotalCount,
  fetchMyRequests,
  fetchRequests,
  fetchDropdown,
  getModificationCountFromVersionNo,
  mapRequestListItem,
  normalizeServerPageRows,
  parseApiResponse,
  saveRequestActions,
  type DropdownItem,
  type RequestFilterParams,
  type RequestListItem,
  type SaveRequestActionsPayload,
} from "@/services/servicesApi";
import { useAuthStore } from "@/store/useAuthStore";
import { REQUEST_ACTION_TYPES } from "@/constants/requestActionConstants";
import { useDebouncedSearch } from "@/hooks/useDebouncedSearch";

interface NominationTableProps {
  activeTab?: string;
}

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

const isRequestActionSuccess = (response: unknown): boolean => {
  let value = response;
  for (let depth = 0; depth < 5; depth += 1) {
    if (typeof value === "number") return Number.isInteger(value) && value >= 1;
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (/^-?\d+$/.test(trimmed)) return Number(trimmed) >= 1;
      if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
        try {
          value = JSON.parse(trimmed) as unknown;
          continue;
        } catch {
          return false;
        }
      }
      return false;
    }
    if (Array.isArray(value)) {
      value = value[0];
      continue;
    }
    if (!value || typeof value !== "object") return false;

    const record = value as Record<string, unknown>;
    const resultKey = Object.keys(record).find((key) =>
      ["result", "data"].includes(key.toLowerCase())
    );
    if (!resultKey) return false;
    value = record[resultKey];
  }
  return false;
};

const NominationTable: React.FC<NominationTableProps> = ({ activeTab }) => {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
  const [draftStatus, setDraftStatus] = useState("all");
  const [draftCategory, setDraftCategory] = useState("");
  const [draftFromDate, setDraftFromDate] = useState("");
  const [draftToDate, setDraftToDate] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const navigate = useNavigate();
  const [pageSize, setPageSize] = useState(10);
  const authUserId = useAuthStore((state) => state.userId);
  const [requestData, setRequestData] = useState<Nomination[]>([]);
  const [totalRecords, setTotalRecords] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [statusOptions, setStatusOptions] = useState<DropdownItem[]>([]);
  const [categoryOptions, setCategoryOptions] = useState<DropdownItem[]>([]);
  const statusOptionsRef = useRef<DropdownItem[]>([]);
  const categoryOptionsRef = useRef<DropdownItem[]>([]);
  const fetchSeqRef = useRef(0);
  const resetPage = useCallback(() => setCurrentPage(1), []);
  const debouncedSearch = useDebouncedSearch(search, resetPage);
  const [withdrawTarget, setWithdrawTarget] = useState<Nomination | null>(null);
  const [withdrawReason, setWithdrawReason] = useState("");
  const [withdrawError, setWithdrawError] = useState("");
  const [isSubmittingWithdraw, setIsSubmittingWithdraw] = useState(false);

  const resolveStatusId = useCallback((filterKey: string): number | undefined => {
    if (!filterKey || filterKey === "all") return undefined;
    const key = filterKey.toLowerCase().trim();
    const matched = statusOptionsRef.current.find((item) => {
      if (String(item.ID) === filterKey) return true;
      const name = String(item.Name || "").toLowerCase().trim();
      if (key === "pending") return name.includes("pending") || name.includes("review");
      if (key === "clarification") return name.includes("clarif");
      if (key === "modify") return name.includes("modif");
      if (key === "approved") return name === "approved";
      if (key === "rejected") return name.includes("reject");
      if (key === "withdrawn") return name.includes("withdraw");
      if (key === "reassigned" || key === "delegated") {
        return name.includes("re-assign") || name.includes("delegat");
      }
      return name === key;
    });
    return matched?.ID;
  }, []);

  // Fetch my requests from backend with server-side pagination
  const loadMyRequests = useCallback(async () => {
    const userID = Number(authUserId);
    if (!Number.isInteger(userID) || userID <= 0) {
      setIsLoading(false);
      setRequestData([]);
      setTotalRecords(0);
      return;
    }

    const fetchSeq = ++fetchSeqRef.current;

    try {
      setIsLoading(true);

      const params: RequestFilterParams = {
        pageNo: currentPage,
        recordCount: pageSize,
      };

      if (debouncedSearch) {
        params.searchText = debouncedSearch;
      }

      const activeStatusKey =
        statusFilter && statusFilter !== "all"
          ? statusFilter
          : activeTab && activeTab !== "all"
            ? activeTab
            : "";
      const resolvedStatusId = resolveStatusId(activeStatusKey);
      if (resolvedStatusId !== undefined) {
        params.statusID = resolvedStatusId;
      }

      if (categoryFilter) {
        const matchedCategory = categoryOptionsRef.current.find(
          (c) =>
            String(c.ID) === categoryFilter ||
            c.Name.toLowerCase() === categoryFilter.toLowerCase()
        );
        if (matchedCategory) {
          params.catID = matchedCategory.ID;
        }
      }

      if (fromDate) params.fromDate = fromDate;
      if (toDate) params.toDate = toDate;

      const response = await fetchMyRequests(userID, params);
      if (fetchSeq !== fetchSeqRef.current) return;

      const apiData = parseApiResponse<RequestListItem>(response);
      if (apiData.length === 0 && currentPage > 1) {
        setCurrentPage(1);
        return;
      }

      const apiTotal = extractApiTotalCount(apiData, 0);
      const mappedRows = apiData.map(mapRequestListItem);
      let failedVersionChecks = false;
      const verifiedRows = await Promise.all(mappedRows.map(async (row) => {
        if (row.modificationCount !== undefined) return row;

        const requestID = Number(row.RequestID || row.id);
        if (!Number.isInteger(requestID) || requestID <= 0) {
          failedVersionChecks = true;
          console.error(`Cannot verify modification limit for request ${row.id}: invalid request ID.`);
          return row;
        }

        try {
          const requestResponse = await fetchRequests(userID, requestID);
          const requestRecord = parseApiResponse<RequestListItem>(requestResponse)[0];
          const modificationCount = getModificationCountFromVersionNo(requestRecord?.VersionNo);
          if (modificationCount === undefined) {
            throw new Error("The request response did not contain a valid VersionNo.");
          }
          return { ...row, versionNo: String(requestRecord?.VersionNo), modificationCount };
        } catch (error) {
          failedVersionChecks = true;
          console.error(`Failed to verify modification limit for request ${requestID}:`, error);
          return row;
        }
      }));
      if (fetchSeq !== fetchSeqRef.current) return;
      if (failedVersionChecks) {
        toast.error("Unable to verify the modification limit for one or more requests. Their Modify actions are hidden.");
      }

      const mappedData = normalizeServerPageRows(
        verifiedRows,
        currentPage,
        pageSize
      );

      setTotalRecords(apiTotal);
      setRequestData(mappedData);
    } catch (error) {
      if (fetchSeq !== fetchSeqRef.current) return;
      console.error("Fetch My Requests Error:", error);
      toast.error("Unable to fetch my requests.");
      setRequestData([]);
      setTotalRecords(0);
    } finally {
      if (fetchSeq === fetchSeqRef.current) {
        setIsLoading(false);
      }
    }
  }, [
    authUserId,
    currentPage,
    pageSize,
    debouncedSearch,
    activeTab,
    statusFilter,
    categoryFilter,
    fromDate,
    toDate,
    resolveStatusId,
  ]);

  // Load dropdown values dynamically from backend
  useEffect(() => {
    let isMounted = true;
    const loadDropdowns = async () => {
      try {
        const [statusRes, catRes] = await Promise.all([
          fetchDropdown({ dropDownID: 1 }),
          fetchDropdown({ dropDownID: 2 }),
        ]);
        if (!isMounted) return;
        const parsedStatuses = parseApiResponse<DropdownItem>(statusRes);
        const parsedCategories = parseApiResponse<DropdownItem>(catRes);
        statusOptionsRef.current = parsedStatuses;
        categoryOptionsRef.current = parsedCategories;
        setStatusOptions(parsedStatuses);
        setCategoryOptions(parsedCategories);

        if ((activeTab && activeTab !== "all") || statusFilter !== "all" || categoryFilter) {
          void loadMyRequests();
        }
      } catch (err) {
        console.error("Failed to load dropdown options:", err);
      }
    };
    void loadDropdowns();
    return () => {
      isMounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (authUserId && authUserId > 0) {
      void loadMyRequests();
    } else {
      setRequestData([]);
      setTotalRecords(0);
      setIsLoading(false);
    }

    const handleUpdate = () => {
      void loadMyRequests();
    };

    window.addEventListener("easyapprove_nominations_updated", handleUpdate);
    window.addEventListener("storage", handleUpdate);
    return () => {
      window.removeEventListener("easyapprove_nominations_updated", handleUpdate);
      window.removeEventListener("storage", handleUpdate);
    };
  }, [authUserId, loadMyRequests]);

  // Reset to page 1 when external tab changes
  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab]);

  const hasActiveFilters =
    statusFilter !== "all" ||
    categoryFilter !== "" ||
    Boolean(fromDate) ||
    Boolean(toDate);

  const activeFilterCount =
    (statusFilter !== "all" ? 1 : 0) +
    (categoryFilter !== "" ? 1 : 0) +
    (fromDate || toDate ? 1 : 0);

  const handleOpenFilterPanel = () => {
    setDraftStatus(statusFilter);
    setDraftCategory(categoryFilter);
    setDraftFromDate(fromDate);
    setDraftToDate(toDate);
    setIsFilterPanelOpen(true);
  };

  const handleApplyFilters = () => {
    setStatusFilter(draftStatus);
    setCategoryFilter(draftCategory);
    setFromDate(draftFromDate);
    setToDate(draftToDate);
    setCurrentPage(1);
    setIsFilterPanelOpen(false);
    toast.success("Filters applied successfully.");
  };

  const handleResetFilters = () => {
    setDraftStatus("all");
    setDraftCategory("");
    setDraftFromDate("");
    setDraftToDate("");
    setStatusFilter("all");
    setCategoryFilter("");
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
          className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-700 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 transition"
          value={draftStatus}
          onChange={(e) => setDraftStatus(e.target.value)}
        >
          <option value="all">Select Status</option>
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
          className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-700 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 transition"
          value={draftCategory}
          onChange={(e) => setDraftCategory(e.target.value)}
        >
          <option value="">Select Category</option>
          {categoryOptions.map((cat) => (
            <option key={cat.ID} value={cat.Name}>
              {cat.Name}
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
    const exportData = requestData.map((r) => ({
      "ID": r.number || "",
      "Title": r.title,
      "Type": r.type || r.category || "",
      "Requester Org": r.department || "",
      "Requested By": r.requesterName || "",
      "Approver": r.primaryApproverName  || "",
      "Submission Date": formatDate(r.createdAt || r.submittedDate),
      "Deadline": r.deadline || "",
      "Status": r.status,
    }));
    exportToCsv(exportData, "my-requests.csv");
    toast.success("Requests exported to CSV successfully.");
  };

  const handleOpenDetails = (r: Nomination) => {
    const targetId = r.RequestID || r.id;
    navigate(`/my-request/${targetId}`);
  };

  const handleRemindApprover = (r: Nomination) => {
    nominationService.wfRemind(r.id);
    toast.success(
      `Reminder sent to ${r.primaryApproverName || ""
      } for request ${r.number || r.id}.`
    );
  };

  const handleModifyRequest = async (r: Nomination) => {
    const targetId = Number(r.RequestID || r.id);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      toast.error("Request not found.");
      return;
    }
    if (r.modificationCount === undefined) {
      toast.error("Unable to verify the modification limit. Refresh the request list and try again.");
      return;
    }
    if (r.modificationCount >= 3) {
      toast.error("This request has reached the maximum of 3 modification attempts.");
      return;
    }

    const currentUserId = Number(authUserId) > 0 ? Number(authUserId) : 2;
    const payload: SaveRequestActionsPayload = {
      requestAction: {
        requestID: targetId,
        statusBy: currentUserId,
        statusReason: "Request reopened for requester modification",
        updatedBy: currentUserId,
        assignedTo: 0,
        assignedBy: 0,
        assignedAt: new Date().toISOString(),
        createdBy: 0,
      },
      attachments: [],
    };

    try {
      const result = await saveRequestActions(
        REQUEST_ACTION_TYPES.UNDER_MODIFICATION,
        payload
      );
      if (!isRequestActionSuccess(result)) {
        throw new Error("Request not found or modification action could not be saved.");
      }
    } catch (error) {
      console.error("Save Under Modification Action Error:", error);
      toast.error(
        error instanceof Error
          ? error.message
          : "Modification action could not be saved."
      );
      return;
    }

    navigate(`/modify/${targetId}`);
  };

  const handleWithdrawRequest = (r: Nomination) => {
    setWithdrawTarget(r);
    setWithdrawReason("");
    setWithdrawError("");
  };

  const handleConfirmWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!withdrawTarget) return;
    if (!withdrawReason.trim()) {
      setWithdrawError("Please enter a mandatory withdrawal reason.");
      return;
    }

    const requestId = Number(withdrawTarget.RequestID ?? withdrawTarget.id);
    if (!Number.isInteger(requestId) || requestId <= 0) {
      setWithdrawError("Request not found.");
      return;
    }

    const currentUserId = Number(authUserId);
    if (!Number.isInteger(currentUserId) || currentUserId <= 0) {
      setWithdrawError("Missing or invalid logged-in user ID.");
      return;
    }

    setIsSubmittingWithdraw(true);
    try {
      const result = await saveRequestActions(REQUEST_ACTION_TYPES.WITHDRAW, {
        requestAction: {
          requestID: requestId,
          statusBy: currentUserId,
          statusReason: withdrawReason.trim(),
          updatedBy: currentUserId,
          assignedTo: 0,
          assignedBy: 0,
          assignedAt: new Date().toISOString(),
          createdBy: 0,
        },
        attachments: [],
      });

      if (!isRequestActionSuccess(result)) {
        throw new Error("Request not found or withdrawal could not be saved.");
      }

      toast.warning(`Request ${withdrawTarget.number || withdrawTarget.id} has been withdrawn.`);
      setWithdrawTarget(null);
      setWithdrawReason("");
      setWithdrawError("");
      await loadMyRequests();
    } catch (error) {
      console.error("Save Withdraw Action Error:", error);
      setWithdrawError(
        error instanceof Error ? error.message : "Withdrawal could not be saved."
      );
    } finally {
      setIsSubmittingWithdraw(false);
    }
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
          return (
            <button
              type="button"
              className="link mono font-semibold text-blue-600 hover:text-blue-800 cursor-pointer"
              onClick={() => handleOpenDetails(r)}
              title="View complete details"
            >
              {r.number || ""}
            </button>
          );
        },
      },
      {
        accessorKey: "title",
        header: "Title",
        cell: ({ row }) => (
          <div
            className="font-semibold text-slate-800 truncate"
            title={row.original.title}
          >
            {row.original.title}
          </div>
        ),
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
        accessorKey: "requesterName",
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
        accessorKey: "primaryApproverName",
        header: "Approver",
        cell: ({ row }) => {
          const r = row.original;
          return (
            <div className="font-medium text-slate-800">
              {r.primaryApproverName  || ""}
            </div>
          );
        },
      },
      {
        accessorKey: "createdAt",
        header: "Submission Date",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-600 whitespace-nowrap">
            {formatDate(row.original.createdAt || row.original.submittedDate)}
          </span>
        ),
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
            <div className="whitespace-nowrap">
              <div className="font-medium text-slate-700">
                {formatDate(r.deadline)}
              </div>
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
          const s = ((r.status as string) || "").toLowerCase().trim();
          const isPending = s === "pending approval";
          const isCompleted =
            s === "approved" ||
            s === "rejected" ||
            s.includes("withdraw") ||
            s === "completed";
          const canModify = !isCompleted && r.modificationCount !== undefined && r.modificationCount < 3;
          // const canWithdraw = !isCompleted;
          const canWithdraw = isPending;

          return (
            <div className="flex items-center justify-center w-full">
              <ActionMenu
                item={r}
                actions={[
                  {
                    label: "View Details",
                    icon: <i className="fa-solid fa-eye text-blue-600 mr-2"></i>,
                    onClick: () => handleOpenDetails(r),
                  },
                  ...(isPending
                    ? [
                      {
                        label: "Remind Approver",
                        icon: (
                          <i className="fa-regular fa-bell text-slate-500 mr-2"></i>
                        ),
                        onClick: () => handleRemindApprover(r),
                      },
                    ]
                    : []),
                  ...(canModify
                    ? [
                      {
                        label: "Modify Request",
                        icon: (
                          <i className="fa-solid fa-pen-to-square text-blue-500 mr-2"></i>
                        ),
                        onClick: () => handleModifyRequest(r),
                      },
                    ]
                    : []),
                  ...(canWithdraw
                    ? [
                      {
                        label: "Withdraw Request",
                        icon: (
                          <i className="fa-solid fa-ban text-rose-500 mr-2"></i>
                        ),
                        variant: "danger" as const,
                        onClick: () => handleWithdrawRequest(r),
                      },
                    ]
                    : []),
                ]}
              />
            </div>
          );
        },
      },
    ],
    [hasActiveFilters, activeFilterCount]
  );

  const currentRows = requestData;

  return (
    <>
      <section className="card bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        {/* Top Header matching reference screenshot */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
          {/* Left: Icon Badge + Title + Subtitle */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100/60 shadow-xs">
              <UserCheck className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
                My Requests
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                View and manage registered request records
              </p>
            </div>
          </div>

          {/* Right: Search, Date Range, Filter/Actions Sliders, Add Button */}
          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            <div className="w-full sm:w-64 md:w-72">
              <TableSearch
                value={search}
                onChange={setSearch}
                placeholder="Search Request / ID / Approver"
                allowClear
              />
            </div>

            <TableToolbarActions
              isFilterOpen={isFilterPanelOpen}
              onOpenFilter={handleOpenFilterPanel}
              onCloseFilter={() => setIsFilterPanelOpen(false)}
              onApplyFilters={handleApplyFilters}
              onClearFilters={handleResetFilters}
              filterPanelTitle="Filter My Requests"
              filterPanelContent={filterPanelContent}
              hasActiveFilters={hasActiveFilters}
              activeFilterCount={activeFilterCount}
              onExport={handleExport}
              exportTitle="Export Requests CSV"
              onPrint={() => window.print()}
              onAdd={() => navigate("/create-request")}
              addTitle="Create Request"
              showFilterAction={false}
            />
          </div>
        </div>

        {/* Existing React DataTable Component matching dark navy header */}
        <DataTable
          columns={columns}
          data={currentRows}
          isLoading={isLoading}
          skeletonRows={pageSize || 10}
          emptyMessage={
            isLoading
              ? "Loading requests from server..."
              : search
                ? "No requests match your search criteria."
                : "No requests in this category."
          }
          tableClassName="tbl"
          headerClassName="bg-[#0B132B]"
          headCellClassName="text-xs font-semibold text-white tracking-normal py-3.5 px-4"
          cellClassName="py-3.5 px-4 text-xs border-b border-slate-100"
          rowClassName="hover:bg-slate-50/80 transition"
        />

        {/* Existing React Pagination Component */}
        {totalRecords > 0 && (
          <div className="p-4 border-t border-slate-100">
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

      {/* Withdraw Modal if triggered from row action */}
      {withdrawTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-100 overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                <i className="fa-solid fa-ban text-rose-600"></i> Withdraw Approval Request?
              </h3>
              <button
                type="button"
                onClick={() => setWithdrawTarget(null)}
                disabled={isSubmittingWithdraw}
                className="text-slate-400 hover:text-slate-600 text-lg leading-none"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleConfirmWithdraw} className="p-5 space-y-4">
              <p className="text-xs text-slate-500 leading-relaxed">
                The request <b>{withdrawTarget.number || withdrawTarget.id}</b> will be withdrawn
                and removed from active approval queues. All version records and attachments will be
                preserved in audit archives.
              </p>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Reason for Withdrawal <span className="text-rose-500">*</span>
                </label>
                <textarea
                  value={withdrawReason}
                  onChange={(e) => {
                    setWithdrawReason(e.target.value);
                    setWithdrawError("");
                  }}
                  rows={3}
                  placeholder="State the operational reason for withdrawing this request..."
                  className="w-full text-sm border border-slate-300 rounded-xl p-3 focus:border-rose-600 focus:ring-1 focus:ring-rose-600 outline-none"
                  required
                />
                {withdrawError && (
                  <p className="text-xs text-rose-600 mt-1 font-medium">{withdrawError}</p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setWithdrawTarget(null)}
                  disabled={isSubmittingWithdraw}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingWithdraw}
                  className="px-5 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmittingWithdraw ? "Withdrawing..." : "Confirm Withdrawal"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};

export default NominationTable;