import React, { useCallback, useMemo, useRef, useState } from "react";
import type { ColumnDef, VisibilityState } from "@tanstack/react-table";
import { History, SquareChartGantt, Ticket } from "lucide-react";
import { ActionMenu } from "@/common/ActionMenu";
import { CustomPanel } from "@/common/CustomPanel";
import { DataTable } from "@/common/Datatable";
import { FilterGrid } from "@/common/FilterGrid";
import { Pagination } from "@/common/Pagination";
import { TableToolbarActions } from "@/common/TableToolbarActions";
import { RecordDetailPanelContent } from "@/components/shared/RecordDetailPanelContent";
import {
  SurveyResponseDetailTabs,
  type SurveyResponseDetailTab,
} from "@/components/SurveyResponse/SurveyResponseDetailTabs";
import { TicketRowDetailPanel } from "@/components/Ticket/TicketRowDetailPanel";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { DatePicker } from "@/components/ui/date-picker";
import {
  MultiSelect,
  SearchableSelect,
  type MultiSelectOption,
} from "@/components/ui/multi-select";
import { toast } from "@/components/ui/sonner";
import { useDebouncedSearch } from "@/hooks/useDebouncedSearch";
import { useRecordDetailLoader } from "@/hooks/useRecordDetailLoader";
import { getNpsBadgeVariant } from "@/lib/badgeUtils";
import { fetchTicketRecordById } from "@/lib/recordDetailHelpers";
import {
  getRelatedTicketsForPatient,
  getSurveyResponseForTicket,
  getTicketDetailMetadata,
} from "@/lib/ticketResponseHelpers";
import { exportToCsv } from "@/lib/utils";
import {
  EMPTY_TICKET_FILTERS,
  TICKET_RECORDS,
  TICKET_SURVEY_OPTIONS,
  TICKET_TYPE_OPTIONS,
  TICKET_WORKFLOW_STATUS_OPTIONS,
  filterTicketRecords,
  getTicketHistory,
  normalizeTicketDayTime,
  validateTicketDateRange,
  type TicketFilterValues,
  type TicketHistoryEntry,
  type TicketPriority,
  type TicketRecord,
  type TicketStatus,
  type TicketTypeOption,
} from "@/mocks/ticket.mock";

const TICKET_PAGE_SIZES = [5, 10, 20, 30];

const getPriorityBadgeVariant = (priority: TicketPriority): BadgeVariant => {
  switch (priority) {
    case "High":
      return "danger";
    case "Medium":
      return "warning";
    default:
      return "info";
  }
};

const getTicketStatusBadgeVariant = (status: TicketStatus): BadgeVariant => {
  switch (status) {
    case "Closed":
      return "success";
    case "In Progress":
      return "info";
    default:
      return "warning";
  }
};

const getWorkflowStatusBadgeVariant = (status: string): BadgeVariant => {
  switch (status) {
    case "Closed":
    case "Completed":
      return "success";
    case "In Progress":
      return "info";
    case "Delayed":
    case "Re-Opened":
      return "danger";
    default:
      return "warning";
  }
};

const getHistoryDotClass = (tone: TicketHistoryEntry["tone"]): string => {
  switch (tone) {
    case "closed":
      return "bg-emerald-600";
    case "progress":
      return "bg-[#047457]";
    case "assigned":
      return "bg-amber-500";
    default:
      return "bg-[#08805e]";
  }
};

const TicketTable: React.FC = () => {
  const [records, setRecords] = useState<TicketRecord[]>(() => TICKET_RECORDS);
  const recordsRef = useRef(records);
  recordsRef.current = records;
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
  const [selectedTicketType, setSelectedTicketType] =
    useState<TicketTypeOption>("My Tickets");
  const [selectedTicketStatuses, setSelectedTicketStatuses] = useState<string[]>(
    []
  );
  const [selectedTicketHistory, setSelectedTicketHistory] =
    useState<TicketRecord | null>(null);
  const responseDetailLoader = useRecordDetailLoader<TicketRecord, string>(
    (ticketNo) => fetchTicketRecordById(ticketNo, recordsRef.current)
  );
  const selectedResponseTicket = responseDetailLoader.data;
  const [selectedRowTicket, setSelectedRowTicket] =
    useState<TicketRecord | null>(null);
  const [responsePanelSection, setResponsePanelSection] = useState<
    "response" | "tickets"
  >("response");
  const [responseDetailTab, setResponseDetailTab] =
    useState<SurveyResponseDetailTab>("patient-details");

  const ticketTypeOptions = useMemo<MultiSelectOption[]>(
    () =>
      TICKET_TYPE_OPTIONS.map((typeOption) => ({
        value: typeOption,
        label: typeOption,
      })),
    []
  );

  const ticketStatusOptions = useMemo<MultiSelectOption[]>(
    () =>
      TICKET_WORKFLOW_STATUS_OPTIONS.map((statusOption) => ({
        value: statusOption,
        label: statusOption,
      })),
    []
  );

  const handleTicketTypeChange = useCallback((nextType: string) => {
    setSelectedTicketType((nextType as TicketTypeOption) || "My Tickets");
    setCurrentPage(1);
  }, []);

  const handleTicketStatusChange = useCallback((nextStatuses: string[]) => {
    setSelectedTicketStatuses(nextStatuses);
    setCurrentPage(1);
  }, []);

  const ticketHistoryEntries = useMemo(
    () =>
      selectedTicketHistory ? getTicketHistory(selectedTicketHistory) : [],
    [selectedTicketHistory]
  );

  const handleOpenResponse = useCallback(
    (record: TicketRecord) => {
      setResponsePanelSection("response");
      setResponseDetailTab("patient-details");
      responseDetailLoader.openById(record.ticketNo);
    },
    [responseDetailLoader]
  );

  const handleOpenHistory = useCallback((record: TicketRecord) => {
    setSelectedTicketHistory(record);
  }, []);

  const handleCloseResponsePanel = useCallback(() => {
    responseDetailLoader.close();
  }, [responseDetailLoader]);

  const handleMarkResponseNotApplicable = useCallback(() => {
    if (!selectedResponseTicket) return;
    toast.info(`${selectedResponseTicket.ticketNo} marked as Not Applicable.`);
    responseDetailLoader.close();
  }, [selectedResponseTicket, responseDetailLoader]);

  const relatedTicketsForPanel = useMemo(
    () =>
      selectedResponseTicket
        ? getRelatedTicketsForPatient(selectedResponseTicket, records)
        : [],
    [selectedResponseTicket, records]
  );

  const handleSaveRowTicket = useCallback((updated: TicketRecord) => {
    setRecords((prev) =>
      prev.map((item) => (item.ticketNo === updated.ticketNo ? updated : item))
    );
  }, []);

  const activeDetailTicket = selectedResponseTicket;

  const linkedSurveyResponse = useMemo(
    () =>
      selectedResponseTicket
        ? getSurveyResponseForTicket(selectedResponseTicket)
        : null,
    [selectedResponseTicket]
  );

  const activeTicketMetadata = useMemo(
    () =>
      activeDetailTicket ? getTicketDetailMetadata(activeDetailTicket) : null,
    [activeDetailTicket]
  );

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
    () =>
      filterTicketRecords(records, debouncedSearch, {
        ...appliedFilters,
        ticketType: selectedTicketType,
        ticketStatuses: selectedTicketStatuses,
      }),
    [
      records,
      debouncedSearch,
      appliedFilters,
      selectedTicketType,
      selectedTicketStatuses,
    ]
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
          <Badge variant={getPriorityBadgeVariant(row.original.priority)}>
            {row.original.priority}
          </Badge>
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
          <Badge
            variant={getNpsBadgeVariant(row.original.npsRating)}
            className="min-w-7 justify-center"
          >
            {row.original.npsRating}
          </Badge>
        ),
      },
      // {
      //   accessorKey: "response",
      //   header: "Response",
      //   enableSorting: false,
      //   cell: ({ row }) => (
      //     <button
      //       type="button"
      //       onClick={(e) => {
      //         e.stopPropagation();
      //         handleOpenResponse(row.original);
      //       }}
      //       aria-label={`View response for ${row.original.ticketNo}`}
      //       className="text-xs font-medium text-blue-600 hover:text-blue-800 underline cursor-pointer"
      //     >
      //       View
      //     </button>
      //   ),
      // },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => (
          <Badge variant={getTicketStatusBadgeVariant(row.original.status)}>
            {row.original.status}
          </Badge>
        ),
      },
      {
        id: "action",
        header: "Action",
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => (
          <ActionMenu
            item={row.original}
            actions={[
              {
                label: "View Response",
                icon: <SquareChartGantt className="w-4 h-4 text-blue-600" />,
                onClick: handleOpenResponse,
              },
              {
                label: "History",
                icon: <History className="w-4 h-4 text-slate-600" />,
                onClick: handleOpenHistory,
              },
            ]}
          />
        ),
      },
    ],
    [handleOpenResponse, handleOpenHistory]
  );

  // Exact seven filter fields in exact order specified
  const filterPanelContent = (
    <FilterGrid className="text-xs">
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
      </div>

      {dateError && (
        <p className="sm:col-span-2 text-[11px] text-rose-600 font-medium">
          {dateError}
        </p>
      )}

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
    </FilterGrid>
  );

  return (
    <>
      <section className="card bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        {/* Top Header matching My Request reference layout */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col 2xl:flex-row 2xl:items-center 2xl:justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0 2xl:shrink-0">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100/60 shadow-xs">
              <Ticket className="w-5 h-5 text-blue-600" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
                Ticket
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Track and filter patient feedback tickets and SLAs
              </p>
            </div>
          </div>

          <TableToolbarActions
            className="xl:w-full xl:justify-start 2xl:w-auto 2xl:justify-end"
            beforeColumnVisibilityActions={
              <div className="flex items-center gap-2 flex-wrap min-w-0">
                <div className="flex items-center gap-1.5 shrink-0">
                  <label
                    htmlFor="ticket-type-filter"
                    className="text-xs font-semibold text-slate-700 whitespace-nowrap"
                  >
                    Ticket Type :
                  </label>
                  <div className="w-[122px]">
                    <SearchableSelect
                      id="ticket-type-filter"
                      options={ticketTypeOptions}
                      value={selectedTicketType}
                      onChange={handleTicketTypeChange}
                      placeholder="Select"
                      searchPlaceholder="Search"
                      searchAriaLabel="Search ticket types"
                      emptyMessage="No matching ticket types found."
                      allowClearOption={false}
                      className="min-h-[36px] h-9 border-slate-200 hover:border-slate-300 text-xs"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <label
                    htmlFor="ticket-status-filter"
                    className="text-xs font-semibold text-slate-700 whitespace-nowrap"
                  >
                    Ticket Status :
                  </label>
                  <div className="w-[136px]">
                    <MultiSelect
                      id="ticket-status-filter"
                      options={ticketStatusOptions}
                      value={selectedTicketStatuses}
                      onChange={handleTicketStatusChange}
                      placeholder="None selected"
                      placeholderClassName="text-slate-700"
                      searchPlaceholder="Search"
                      searchAriaLabel="Search ticket statuses"
                      selectAllLabel="Select all"
                      emptyMessage="No matching ticket statuses found."
                      maxVisibleBadges={1}
                      className="min-h-[36px] h-9 border-slate-200 hover:border-slate-300 text-xs"
                    />
                  </div>
                </div>
              </div>
            }
            columns={columns}
            columnVisibility={columnVisibility}
            onColumnVisibilityChange={setColumnVisibility}
            searchValue={search}
            onSearchChange={setSearch}
            searchDelay={0}
            searchPlaceholder="Search Ticket / UHID / Patient / Category / Status"
            searchClassName="w-full sm:w-44 lg:w-44 2xl:w-48"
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
          onRowClick={(record) => setSelectedRowTicket(record)}
          columnVisibility={columnVisibility}
          onColumnVisibilityChange={setColumnVisibility}
          stickyColumns={false}
          emptyMessage="No matching records found"
          tableClassName="tbl"
          headerClassName="bg-[#0B132B]"
          headCellClassName="text-xs font-semibold text-white tracking-normal py-3.5 px-4"
          cellClassName="py-3.5 px-4 text-xs border-b border-slate-100"
          rowClassName="hover:bg-slate-50/80 transition cursor-pointer"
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

      <CustomPanel
        isOpen={Boolean(selectedTicketHistory)}
        onClose={() => setSelectedTicketHistory(null)}
        title="Ticket History"
        width="560px"
        headerExtra={
          selectedTicketHistory ? (
            <Badge
              variant={getTicketStatusBadgeVariant(
                selectedTicketHistory.status
              )}
            >
              {selectedTicketHistory.status}
            </Badge>
          ) : null
        }
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setSelectedTicketHistory(null)}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition cursor-pointer"
            >
              Close
            </button>
          </div>
        }
      >
        {selectedTicketHistory && (
          <div className="space-y-5 text-xs">
            {/* Ticket Overview Summary */}
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2">
              {[
                ["Ticket No", selectedTicketHistory.ticketNo],
                ["Patient Name", selectedTicketHistory.patientName],
                ["UHID No", selectedTicketHistory.uhidNo],
                ["Survey Name", selectedTicketHistory.surveyName],
                ["Ticket Category", selectedTicketHistory.ticketCategory],
                ["Assigned To", selectedTicketHistory.assignedTo],
                ["Raised On", selectedTicketHistory.raisedOn],
                ["DeadLine", selectedTicketHistory.deadLine],
                ["Priority", selectedTicketHistory.priority],
                ["NPS Rating", String(selectedTicketHistory.npsRating)],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="grid grid-cols-[100px_10px_1fr] items-baseline"
                >
                  <span className="text-slate-500 font-medium">{label}</span>
                  <span className="text-slate-400">:</span>
                  <span
                    className="text-slate-800 font-semibold truncate"
                    title={value}
                  >
                    {value}
                  </span>
                </div>
              ))}
            </div>

            {/* Ticket Timeline */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-1.5">
                <History className="w-3.5 h-3.5" />
                Activity Timeline
              </h4>

              <div className="relative pl-6 space-y-5 border-l-2 border-slate-200 ml-2">
                {ticketHistoryEntries.map((entry) => (
                  <div key={entry.id} className="relative">
                    <span
                      className={`absolute -left-[31px] top-1 w-3.5 h-3.5 rounded-full border-2 border-white shadow-2xs ${getHistoryDotClass(
                        entry.tone
                      )}`}
                    />
                    <div className="rounded-lg border border-slate-200/80 bg-white p-3 space-y-1.5 shadow-2xs">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="font-semibold text-slate-900">
                          {entry.title}
                        </span>
                        <Badge
                          variant={getTicketStatusBadgeVariant(
                            entry.statusAfter
                          )}
                        >
                          {entry.statusAfter}
                        </Badge>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {entry.description}
                      </p>
                      <p className="text-[11px] text-slate-400 font-medium">
                        By {entry.actor} &bull; {entry.timestamp}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </CustomPanel>

      {/* Response & View Tickets CustomPanel (referencing Survey Response View Response) */}
      <CustomPanel
        isOpen={responseDetailLoader.isOpen}
        onClose={handleCloseResponsePanel}
        title="View Response"
        width="700px"
        headerTitle={
          <div
            role="tablist"
            aria-label="Response and Ticket Details Views"
            className="flex items-center gap-4"
          >
            <button
              type="button"
              role="tab"
              aria-selected={responsePanelSection === "response"}
              onClick={() => setResponsePanelSection("response")}
              className={`pb-1 text-sm font-semibold transition-colors border-b-2 cursor-pointer ${responsePanelSection === "response"
                ? "border-[#08805e] text-slate-900"
                : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
            >
              View Response
            </button>
            <span
              className="h-4 w-px bg-slate-300 shrink-0"
              aria-hidden="true"
            />
            <button
              type="button"
              role="tab"
              aria-selected={responsePanelSection === "tickets"}
              onClick={() => setResponsePanelSection("tickets")}
              className={`pb-1 text-sm font-semibold transition-colors border-b-2 cursor-pointer ${responsePanelSection === "tickets"
                ? "border-[#08805e] text-slate-900"
                : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
            >
              View Tickets
            </button>
          </div>
        }
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={handleCloseResponsePanel}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition cursor-pointer"
            >
              Close
            </button>
            {selectedResponseTicket && (
              <button
                type="button"
                onClick={handleMarkResponseNotApplicable}
                className="px-4 py-2 text-xs font-semibold text-white rounded-lg bg-[#08805e] hover:bg-[#066a4e] transition cursor-pointer shadow-xs"
              >
                Not Applicable
              </button>
            )}
          </div>
        }
      >
        <RecordDetailPanelContent
          isLoading={responseDetailLoader.isLoading}
          error={responseDetailLoader.error}
          isEmpty={!selectedResponseTicket}
          emptyMessage="No response details found for the selected ticket."
          onRetry={responseDetailLoader.retry}
        >
          {selectedResponseTicket && responsePanelSection === "response" && linkedSurveyResponse && (
            <SurveyResponseDetailTabs
              record={linkedSurveyResponse}
              activeTab={responseDetailTab}
              onTabChange={setResponseDetailTab}
            />
          )}

          {selectedResponseTicket &&
            responsePanelSection === "tickets" &&
            activeDetailTicket &&
            activeTicketMetadata && (
              <div className="space-y-4 text-xs animate-in fade-in-0 duration-200">
                {/* Ticket No selector row */}
                <div className="rounded-lg border border-slate-200 bg-white px-4 py-3.5 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
                  <label
                    htmlFor="ticket-detail-ticket-no"
                    className="text-xs font-semibold text-slate-700 sm:w-28 shrink-0 flex items-center justify-between"
                  >
                    <span>Ticket No</span>
                    <span className="text-slate-400 hidden sm:inline">:</span>
                  </label>
                  <select
                    id="ticket-detail-ticket-no"
                    value={activeDetailTicket.ticketNo}
                    onChange={() => { }}
                    disabled
                    aria-disabled="true"
                    className="w-full sm:w-64 text-xs py-2 px-3 rounded-lg border border-slate-200 bg-slate-100 font-medium text-slate-500 cursor-not-allowed opacity-90"
                  >
                    {relatedTicketsForPanel.map((ticketOption) => (
                      <option
                        key={ticketOption.ticketNo}
                        value={ticketOption.ticketNo}
                      >
                        {ticketOption.ticketNo}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Ticket Metadata & Description */}
                <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-3 bg-slate-50/80 border-b border-slate-200">
                    <h3 className="text-xs font-semibold text-slate-800">
                      <span className="text-[#08805e]">Ticket Details</span>
                      {" - "}
                      {activeDetailTicket.ticketNo}
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4">
                    {[
                      {
                        label: "UHID No",
                        content: (
                          <span className="text-xs font-semibold text-slate-800 font-mono">
                            {activeDetailTicket.uhidNo || "-"}
                          </span>
                        ),
                      },
                      {
                        label: "Bill No",
                        content: (
                          <span className="text-xs font-semibold text-slate-800 font-mono">
                            {activeDetailTicket.billNo || "-"}
                          </span>
                        ),
                      },
                      {
                        label: "Priority",
                        content: (
                          <Badge
                            variant={getPriorityBadgeVariant(
                              activeDetailTicket.priority
                            )}
                          >
                            {activeDetailTicket.priority}
                          </Badge>
                        ),
                      },
                      {
                        label: "Ticket Category",
                        content: (
                          <span className="text-xs font-semibold text-slate-800 break-words">
                            {activeDetailTicket.ticketCategory || "-"}
                          </span>
                        ),
                      },
                      {
                        label: "Assigned To",
                        content: (
                          <span className="text-xs font-semibold text-slate-800">
                            {activeDetailTicket.assignedTo || "-"}
                          </span>
                        ),
                      },
                      {
                        label: "Email",
                        content: (
                          <span
                            className="text-xs font-semibold text-slate-800 break-all"
                            title={activeTicketMetadata.assigneeEmail}
                          >
                            {activeTicketMetadata.assigneeEmail}
                          </span>
                        ),
                      },
                      {
                        label: "Deadline",
                        content: (
                          <span className="text-xs font-semibold text-slate-800 font-mono">
                            {activeDetailTicket.deadLine || "-"}
                          </span>
                        ),
                      },
                      {
                        label: "Status",
                        content: (
                          <Badge
                            variant={getWorkflowStatusBadgeVariant(
                              activeTicketMetadata.workflowStatusLabel
                            )}
                          >
                            {activeTicketMetadata.workflowStatusLabel}
                          </Badge>
                        ),
                      },
                      {
                        label: "Description",
                        fullWidth: true,
                        content: (
                          <p className="text-xs font-medium text-slate-700 leading-relaxed break-words">
                            {activeTicketMetadata.description}
                          </p>
                        ),
                      },
                    ].map((field) => (
                      <div
                        key={field.label}
                        className={`rounded-md border border-slate-100 bg-slate-50/50 px-3 py-2.5 flex flex-col items-start gap-1${field.fullWidth ? " sm:col-span-2" : ""
                          }`}
                      >
                        <span className="text-[11px] font-medium text-slate-500">
                          {field.label}
                        </span>
                        {field.content}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
        </RecordDetailPanelContent>
      </CustomPanel>

      {/* Row Click Panel (View Response | Ticket No-<id> edit form) */}
      <TicketRowDetailPanel
        ticket={selectedRowTicket}
        onClose={() => setSelectedRowTicket(null)}
        onSaveTicket={handleSaveRowTicket}
      />
    </>
  );
};

export default TicketTable;
