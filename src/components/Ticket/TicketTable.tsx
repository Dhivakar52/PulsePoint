import React, { useCallback, useMemo, useState } from "react";
import type { ColumnDef, VisibilityState } from "@tanstack/react-table";
import { Ticket } from "lucide-react";
import { DataTable } from "@/common/Datatable";
import { Pagination } from "@/common/Pagination";
import { TableToolbarActions } from "@/common/TableToolbarActions";
import { DatePicker } from "@/components/ui/date-picker";
import { toast } from "@/components/ui/sonner";
import { useDebouncedSearch } from "@/hooks/useDebouncedSearch";
import { exportToCsv } from "@/lib/utils";
import {
  EMPTY_TICKET_FILTERS,
  TICKET_RECORDS,
  TICKET_SURVEY_OPTIONS,
  filterTicketRecords,
  normalizeTicketDayTime,
  validateTicketDateRange,
  type TicketFilterValues,
  type TicketPriority,
  type TicketRecord,
  type TicketStatus,
} from "@/mocks/ticket.mock";

const TICKET_PAGE_SIZES = [5, 10, 20, 30];

const getPriorityBadgeClass = (priority: TicketPriority): string => {
  switch (priority) {
    case "High":
      return "bg-rose-100 text-rose-700 border-rose-200";
    case "Medium":
      return "bg-amber-100 text-amber-800 border-amber-200";
    default:
      return "bg-sky-100 text-sky-700 border-sky-200";
  }
};

const getStatusBadgeClass = (status: TicketStatus): string => {
  switch (status) {
    case "Closed":
      return "bg-emerald-100 text-emerald-800 border-emerald-200";
    case "In Progress":
      return "bg-blue-100 text-blue-700 border-blue-200";
    default:
      return "bg-amber-100 text-amber-800 border-amber-200";
  }
};

const getNpsBadgeClass = (rating: number): string => {
  if (rating >= 9) {
    return "bg-emerald-100 text-emerald-800 border-emerald-200";
  }
  if (rating >= 7) {
    return "bg-amber-100 text-amber-800 border-amber-200";
  }
  return "bg-rose-100 text-rose-700 border-rose-200";
};

const TicketTable: React.FC = () => {
  const [search, setSearch] = useState("");
  const [appliedFilters, setAppliedFilters] = useState<TicketFilterValues>(
    EMPTY_TICKET_FILTERS
  );

  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
  const [draftFilters, setDraftFilters] = useState<TicketFilterValues>(
    EMPTY_TICKET_FILTERS
  );
  const [dateError, setDateError] = useState("");

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});

  const resetPage = useCallback(() => setCurrentPage(1), []);
  const debouncedSearch = useDebouncedSearch(search, resetPage, 150);

  const activeFilterCount =
    (appliedFilters.ticketNo.trim() ? 1 : 0) +
    (appliedFilters.uhidNo.trim() ? 1 : 0) +
    (appliedFilters.billNo.trim() ? 1 : 0) +
    (appliedFilters.patientName.trim() ? 1 : 0) +
    (appliedFilters.surveyName ? 1 : 0) +
    (appliedFilters.startDate ? 1 : 0) +
    (appliedFilters.endDate ? 1 : 0);

  const hasActiveFilters = activeFilterCount > 0;

  const handleOpenFilterPanel = () => {
    setDraftFilters(appliedFilters);
    setDateError("");
    setIsFilterPanelOpen(true);
  };

  const handleCloseFilterPanel = () => {
    setDateError("");
    setIsFilterPanelOpen(false);
  };

  const handleApplyFilters = () => {
    const validationError = validateTicketDateRange(
      draftFilters.startDate,
      draftFilters.endDate
    );
    if (validationError) {
      setDateError(validationError);
      return;
    }

    setDateError("");
    setAppliedFilters(draftFilters);
    setCurrentPage(1);
    setIsFilterPanelOpen(false);
  };

  const handleResetFilters = () => {
    setDateError("");
    setDraftFilters(EMPTY_TICKET_FILTERS);
    setAppliedFilters(EMPTY_TICKET_FILTERS);
    setCurrentPage(1);
    setIsFilterPanelOpen(false);
  };

  const filteredRecords = useMemo(
    () => filterTicketRecords(TICKET_RECORDS, debouncedSearch, appliedFilters),
    [debouncedSearch, appliedFilters]
  );

  const totalRecords = filteredRecords.length;
  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const paginatedRecords = useMemo(() => {
    const startIndex = (safeCurrentPage - 1) * pageSize;
    return filteredRecords.slice(startIndex, startIndex + pageSize);
  }, [filteredRecords, safeCurrentPage, pageSize]);

  const handleExport = () => {
    const exportData = filteredRecords.map((r) => ({
      "S.No": r.sNo,
      "Ticket No": r.ticketNo,
      "UHID No": r.uhidNo,
      "Global UHID No": r.globalUhidNo,
      "Bill No": r.billNo,
      "Patient Name": r.patientName,
      "Survey Name": r.surveyName,
      "Ticket Category": r.ticketCategory,
      "Raised On": r.raisedOn,
      Priority: r.priority,
      "Assigned To": r.assignedTo,
      DeadLine: r.deadLine,
      "NPS Rating": r.npsRating,
      Response: r.response,
      Status: r.status,
    }));
    exportToCsv(exportData, "tickets.csv");
    toast.success("Ticket records exported to CSV successfully.");
  };

  const columns = useMemo<ColumnDef<TicketRecord>[]>(
    () => [
      {
        accessorKey: "sNo",
        header: "S.No",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-700">
            {row.original.sNo}
          </span>
        ),
      },
      {
        accessorKey: "ticketNo",
        header: "Ticket No",
        cell: ({ row }) => (
          <span className="font-mono text-xs font-medium text-slate-800 whitespace-nowrap">
            {row.original.ticketNo}
          </span>
        ),
      },
      {
        accessorKey: "uhidNo",
        header: "UHID No",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-700 whitespace-nowrap">
            {row.original.uhidNo}
          </span>
        ),
      },
      {
        accessorKey: "globalUhidNo",
        header: "Global UHID No",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-600 whitespace-nowrap">
            {row.original.globalUhidNo}
          </span>
        ),
      },
      {
        accessorKey: "billNo",
        header: "Bill No",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-600 whitespace-nowrap">
            {row.original.billNo}
          </span>
        ),
      },
      {
        accessorKey: "patientName",
        header: "Patient Name",
        cell: ({ row }) => (
          <span className="text-xs font-medium text-slate-800 whitespace-nowrap">
            {row.original.patientName}
          </span>
        ),
      },
      {
        accessorKey: "surveyName",
        header: "Survey Name",
        cell: ({ row }) => (
          <span className="text-xs text-slate-700 whitespace-nowrap">
            {row.original.surveyName}
          </span>
        ),
      },
      {
        accessorKey: "ticketCategory",
        header: "Ticket Category",
        cell: ({ row }) => (
          <span className="text-xs text-slate-700 whitespace-nowrap">
            {row.original.ticketCategory}
          </span>
        ),
      },
      {
        accessorKey: "raisedOn",
        header: "Raised On",
        sortingFn: (rowA, rowB) => {
          const a = normalizeTicketDayTime(rowA.original.raisedOn) ?? 0;
          const b = normalizeTicketDayTime(rowB.original.raisedOn) ?? 0;
          return a - b;
        },
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-600 whitespace-nowrap">
            {row.original.raisedOn}
          </span>
        ),
      },
      {
        accessorKey: "priority",
        header: "Priority",
        cell: ({ row }) => (
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${getPriorityBadgeClass(
              row.original.priority
            )}`}
          >
            {row.original.priority}
          </span>
        ),
      },
      {
        accessorKey: "assignedTo",
        header: "Assigned To",
        cell: ({ row }) => (
          <span className="text-xs font-medium text-slate-700 whitespace-nowrap">
            {row.original.assignedTo}
          </span>
        ),
      },
      {
        accessorKey: "deadLine",
        header: "DeadLine",
        sortingFn: (rowA, rowB) => {
          const a = normalizeTicketDayTime(rowA.original.deadLine) ?? 0;
          const b = normalizeTicketDayTime(rowB.original.deadLine) ?? 0;
          return a - b;
        },
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-600 whitespace-nowrap">
            {row.original.deadLine}
          </span>
        ),
      },
      {
        accessorKey: "npsRating",
        header: "NPS Rating",
        cell: ({ row }) => (
          <span
            className={`inline-flex items-center justify-center min-w-7 h-6 px-2 rounded text-xs font-semibold border ${getNpsBadgeClass(
              row.original.npsRating
            )}`}
          >
            {row.original.npsRating}
          </span>
        ),
      },
      {
        accessorKey: "response",
        header: "Response",
        cell: ({ row }) => (
          <span
            className="text-xs text-slate-600 block max-w-xs truncate"
            title={row.original.response}
          >
            {row.original.response}
          </span>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => (
          <span
            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${getStatusBadgeClass(
              row.original.status
            )}`}
          >
            {row.original.status}
          </span>
        ),
      },
    ],
    []
  );

  // Exact seven filter fields in exact order specified
  const filterPanelContent = (
    <div className="space-y-4">
      <div>
        <label
          htmlFor="ticket-filter-no"
          className="block text-xs font-semibold text-slate-700 mb-1.5"
        >
          Ticket No
        </label>
        <input
          id="ticket-filter-no"
          type="text"
          value={draftFilters.ticketNo}
          onChange={(e) =>
            setDraftFilters((prev) => ({ ...prev, ticketNo: e.target.value }))
          }
          placeholder="Enter Ticket No"
          className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-700 placeholder:text-slate-400 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 transition"
        />
      </div>

      <div>
        <label
          htmlFor="ticket-filter-uhid"
          className="block text-xs font-semibold text-slate-700 mb-1.5"
        >
          UHID No
        </label>
        <input
          id="ticket-filter-uhid"
          type="text"
          value={draftFilters.uhidNo}
          onChange={(e) =>
            setDraftFilters((prev) => ({ ...prev, uhidNo: e.target.value }))
          }
          placeholder="Enter UHID No"
          className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-700 placeholder:text-slate-400 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 transition"
        />
      </div>

      <div>
        <label
          htmlFor="ticket-filter-bill"
          className="block text-xs font-semibold text-slate-700 mb-1.5"
        >
          Bill No
        </label>
        <input
          id="ticket-filter-bill"
          type="text"
          value={draftFilters.billNo}
          onChange={(e) =>
            setDraftFilters((prev) => ({ ...prev, billNo: e.target.value }))
          }
          placeholder="Enter Bill No"
          className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-700 placeholder:text-slate-400 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 transition"
        />
      </div>

      <div>
        <label
          htmlFor="ticket-filter-patient"
          className="block text-xs font-semibold text-slate-700 mb-1.5"
        >
          Patient Name
        </label>
        <input
          id="ticket-filter-patient"
          type="text"
          value={draftFilters.patientName}
          onChange={(e) =>
            setDraftFilters((prev) => ({
              ...prev,
              patientName: e.target.value,
            }))
          }
          placeholder="Enter Patient Name"
          className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-700 placeholder:text-slate-400 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 transition"
        />
      </div>

      <div>
        <label
          htmlFor="ticket-filter-survey"
          className="block text-xs font-semibold text-slate-700 mb-1.5"
        >
          Survey Name
        </label>
        <select
          id="ticket-filter-survey"
          className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-700 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 transition"
          value={draftFilters.surveyName}
          onChange={(e) =>
            setDraftFilters((prev) => ({ ...prev, surveyName: e.target.value }))
          }
        >
          <option value="">Select</option>
          {TICKET_SURVEY_OPTIONS.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </div>

      <div className="pt-2 border-t border-slate-100 space-y-3">
        <div>
          <span className="block text-xs font-semibold text-slate-700 mb-1.5">
            Start Date
          </span>
          <DatePicker
            id="ticket-filter-start-date"
            value={draftFilters.startDate}
            onChange={(val) => {
              setDraftFilters((prev) => ({ ...prev, startDate: val }));
              setDateError(validateTicketDateRange(val, draftFilters.endDate));
            }}
            placeholder="Select start date"
            allowClear
            maxDate={draftFilters.endDate || undefined}
          />
        </div>

        <div>
          <span className="block text-xs font-semibold text-slate-700 mb-1.5">
            End Date
          </span>
          <DatePicker
            id="ticket-filter-end-date"
            value={draftFilters.endDate}
            onChange={(val) => {
              setDraftFilters((prev) => ({ ...prev, endDate: val }));
              setDateError(
                validateTicketDateRange(draftFilters.startDate, val)
              );
            }}
            placeholder="Select end date"
            allowClear
            minDate={draftFilters.startDate || undefined}
          />
          {dateError && (
            <p className="text-[11px] text-rose-600 mt-1 font-medium">
              {dateError}
            </p>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <section className="card bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
      {/* Top Header matching My Request reference layout */}
      <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100/60 shadow-xs">
            <Ticket className="w-5 h-5 text-blue-600" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
              Ticket
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Track and filter patient feedback tickets and SLAs
            </p>
          </div>
        </div>

        <TableToolbarActions
          columns={columns}
          columnVisibility={columnVisibility}
          onColumnVisibilityChange={setColumnVisibility}
          searchValue={search}
          onSearchChange={setSearch}
          searchDelay={0}
          searchPlaceholder="Search Ticket / UHID / Patient / Category / Status"
          searchAllowClear
          isFilterOpen={isFilterPanelOpen}
          onOpenFilter={handleOpenFilterPanel}
          onCloseFilter={handleCloseFilterPanel}
          onApplyFilters={handleApplyFilters}
          onClearFilters={handleResetFilters}
          filterPanelTitle="Filter Tickets"
          filterPanelContent={filterPanelContent}
          hasActiveFilters={hasActiveFilters}
          activeFilterCount={activeFilterCount}
          onExport={handleExport}
          exportTitle="Export Tickets CSV"
          onPrint={() => window.print()}
          showFilterAction={true}
        />
      </div>

      <DataTable
        columns={columns}
        data={paginatedRecords}
        columnVisibility={columnVisibility}
        onColumnVisibilityChange={setColumnVisibility}
        stickyColumns={false}
        emptyMessage="No matching records found"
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
            pageSizeOptions={TICKET_PAGE_SIZES}
          />
        </div>
      )}
    </section>
  );
};

export default TicketTable;
