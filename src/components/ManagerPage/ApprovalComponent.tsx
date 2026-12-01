import React, { useState, useMemo, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import type { ColumnDef } from "@tanstack/react-table";
import { UserCheck, Eye, RefreshCw, Info } from "lucide-react";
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
  extractApiTotalCount,
  fetchApprovalUsers,
  fetchDropdown,
  mapRequestListItem,
  normalizeServerPageRows,
  parseApiResponse,
  type ApprovalUsersParams,
  type DropdownItem,
  type RequestListItem,
} from "@/services/servicesApi";
import { REQUEST_PARTICIPANT_ROLE_IDS } from "@/constants/requestActionConstants";
import { useAuthStore } from "@/store/useAuthStore";
import { useDebouncedSearch } from "@/hooks/useDebouncedSearch";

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
  const [totalRecords, setTotalRecords] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [statusOptions, setStatusOptions] = useState<DropdownItem[]>([]);
  const [categoryOptions, setCategoryOptions] = useState<DropdownItem[]>([]);
  const statusOptionsRef = useRef<DropdownItem[]>([]);
  const categoryOptionsRef = useRef<DropdownItem[]>([]);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
  const [draftStatus, setDraftStatus] = useState("");
  const [draftType, setDraftType] = useState("");
  const [draftFromDate, setDraftFromDate] = useState("");
  const [draftToDate, setDraftToDate] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const fetchSeqRef = useRef(0);
  const navigate = useNavigate();
  const authUserId = useAuthStore((state) => state.userId);

  const resetPage = useCallback(() => setCurrentPage(1), []);
  const debouncedSearch = useDebouncedSearch(search, resetPage);

  const handleOpenDetails = useCallback((r: Nomination) => {
    const targetId = r.RequestID || r.id;
    navigate(`/approvals/${targetId}`);
  }, [navigate]);

  // Fetch approval users list from backend API with server-side pagination
  const loadApprovals = useCallback(async () => {
    const userID = Number(authUserId);
    if (!Number.isInteger(userID) || userID <= 0) {
      setIsLoading(false);
      setApprovalData([]);
      setTotalRecords(0);
      return;
    }

    const fetchSeq = ++fetchSeqRef.current;

    try {
      setIsLoading(true);

      const params: ApprovalUsersParams = {
        pageNo: currentPage,
        recordCount: pageSize,
      };

      if (debouncedSearch) {
        params.searchText = debouncedSearch;
      }

      if (statusFilter) {
        const statusMatch = statusOptionsRef.current.find(
          (s) =>
            String(s.ID) === statusFilter ||
            s.Name.toLowerCase() === statusFilter.toLowerCase()
        );
        if (statusMatch) {
          params.statusID = statusMatch.ID;
        }
      }

      if (typeFilter) {
        const catMatch = categoryOptionsRef.current.find(
          (c) =>
            String(c.ID) === typeFilter ||
            c.Name.toLowerCase() === typeFilter.toLowerCase()
        );
        if (catMatch) {
          params.catID = catMatch.ID;
        }
      }

      if (fromDate) params.fromDate = fromDate;
      if (toDate) params.toDate = toDate;

      const response = await fetchApprovalUsers(userID, params);
      if (fetchSeq !== fetchSeqRef.current) return;

      const apiData = parseApiResponse<RequestListItem>(response);
      if (apiData.length === 0 && currentPage > 1) {
        setCurrentPage(1);
        return;
      }

      const apiTotal = extractApiTotalCount(apiData, 0);
      const mappedData = normalizeServerPageRows(
        apiData.map(mapRequestListItem),
        currentPage,
        pageSize
      );

      setTotalRecords(apiTotal);
      setApprovalData(mappedData);
    } catch (error) {
      if (fetchSeq !== fetchSeqRef.current) return;
      console.error("Fetch Approval Users Error:", error);
      toast.error("Unable to fetch approval requests.");
      setApprovalData([]);
      setTotalRecords(0);
    } finally {
      if (fetchSeq === fetchSeqRef.current) {
        setIsLoading(false);
      }
    }
  }, [authUserId, currentPage, pageSize, debouncedSearch, statusFilter, typeFilter, fromDate, toDate]);

  // Load dropdowns dynamically from backend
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

        if (statusFilter || typeFilter) {
          void loadApprovals();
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
      void loadApprovals();
    } else {
      setApprovalData([]);
      setTotalRecords(0);
      setIsLoading(false);
    }

    const handleUpdate = () => {
      void loadApprovals();
    };

    window.addEventListener("easyapprove_nominations_updated", handleUpdate);
    window.addEventListener("storage", handleUpdate);
    return () => {
      window.removeEventListener("easyapprove_nominations_updated", handleUpdate);
      window.removeEventListener("storage", handleUpdate);
    };
  }, [authUserId, loadApprovals]);

  const hasActiveFilters =
    statusFilter !== "" ||
    typeFilter !== "" ||
    Boolean(fromDate) ||
    Boolean(toDate);

  const activeFilterCount =
    (statusFilter !== "" ? 1 : 0) +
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
    setDraftStatus("");
    setDraftType("");
    setDraftFromDate("");
    setDraftToDate("");
    setStatusFilter("");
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
    const exportData = approvalData.map((r) => ({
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
                    Info  <Info />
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
              {r.primaryApproverName  || ""}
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

  const currentRows = approvalData;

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
    </div>
  );
};

export default ApprovalComponent;
