import React, { useCallback, useMemo, useState } from "react";
import type { ColumnDef, VisibilityState } from "@tanstack/react-table";
import { AlertCircle, ChevronDown, ChevronUp, List } from "lucide-react";
import { CustomPanel } from "@/common/CustomPanel";
import { DataTable } from "@/common/Datatable";
import { Pagination } from "@/common/Pagination";
import { TableToolbarActions } from "@/common/TableToolbarActions";
import { CreateTicketPanel } from "@/components/SurveyResponse/CreateTicketPanel";
import { DatePicker } from "@/components/ui/date-picker";
import { toast } from "@/components/ui/sonner";
import { useDebouncedSearch } from "@/hooks/useDebouncedSearch";
import { exportToCsv } from "@/lib/utils";
import {
  EMPTY_SURVEY_RESPONSE_FILTERS,
  SURVEY_RESPONSE_COMPLETION_OPTIONS,
  SURVEY_RESPONSE_NAME_OPTIONS,
  SURVEY_RESPONSE_RECORDS,
  SURVEY_RESPONSE_STATUS_OPTIONS,
  filterSurveyResponseRecords,
  getSurveyResponseQuestions,
  normalizeSurveyResponseDayTime,
  validateSurveyResponseDateRange,
  type SurveyResponseFilterValues,
  type SurveyResponseRecord,
} from "@/mocks/surveyResponse.mock";

const SURVEY_RESPONSE_PAGE_SIZES = [5, 10, 20, 30];

const getNpsBadgeClass = (rating: string): string => {
  const numeric = Number(rating);
  if (!Number.isFinite(numeric)) {
    return "bg-amber-100 text-amber-800 border-amber-200";
  }
  if (numeric >= 9) {
    return "bg-emerald-100 text-emerald-800 border-emerald-200";
  }
  if (numeric >= 7) {
    return "bg-amber-100 text-amber-800 border-amber-200";
  }
  return "bg-rose-100 text-rose-700 border-rose-200";
};

const getStatusBadgeClass = (status: SurveyResponseRecord["status"]): string => {
  if (status === "Opened") {
    return "bg-emerald-100 text-emerald-800 border-emerald-200";
  }
  return "bg-amber-100 text-amber-800 border-amber-200";
};

const SurveyResponseTable: React.FC = () => {
  const [records, setRecords] = useState<SurveyResponseRecord[]>(
    SURVEY_RESPONSE_RECORDS
  );
  const [search, setSearch] = useState("");
  const [appliedFilters, setAppliedFilters] =
    useState<SurveyResponseFilterValues>(EMPTY_SURVEY_RESPONSE_FILTERS);

  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
  const [draftFilters, setDraftFilters] = useState<SurveyResponseFilterValues>(
    EMPTY_SURVEY_RESPONSE_FILTERS
  );
  const [dateError, setDateError] = useState("");

  const [selectedResponse, setSelectedResponse] =
    useState<SurveyResponseRecord | null>(null);
  const [isPatientDetailsOpen, setIsPatientDetailsOpen] = useState(true);
  const [isCreateTicketOpen, setIsCreateTicketOpen] = useState(false);

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});

  const resetPage = useCallback(() => setCurrentPage(1), []);
  const debouncedSearch = useDebouncedSearch(search, resetPage, 150);

  const activeFilterCount =
    (appliedFilters.uhidNo.trim() ? 1 : 0) +
    (appliedFilters.billNo.trim() ? 1 : 0) +
    (appliedFilters.patientName.trim() ? 1 : 0) +
    (appliedFilters.surveyName ? 1 : 0) +
    (appliedFilters.surveyStatus ? 1 : 0) +
    (appliedFilters.status ? 1 : 0) +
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
    const validationError = validateSurveyResponseDateRange(
      draftFilters.startDate,
      draftFilters.endDate
    );
    if (validationError) {
      setDateError(validationError);
      toast.error(validationError);
      return;
    }

    setAppliedFilters({
      uhidNo: draftFilters.uhidNo.trim(),
      billNo: draftFilters.billNo.trim(),
      patientName: draftFilters.patientName.trim(),
      surveyName: draftFilters.surveyName,
      surveyStatus: draftFilters.surveyStatus,
      status: draftFilters.status,
      startDate: draftFilters.startDate,
      endDate: draftFilters.endDate,
    });
    setDateError("");
    setCurrentPage(1);
    setIsFilterPanelOpen(false);
    toast.success("Filters applied successfully.");
  };

  const handleResetFilters = () => {
    setDraftFilters(EMPTY_SURVEY_RESPONSE_FILTERS);
    setAppliedFilters(EMPTY_SURVEY_RESPONSE_FILTERS);
    setDateError("");
    setCurrentPage(1);
    toast.info("Filters cleared.");
  };

  const filteredRecords = useMemo(
    () =>
      filterSurveyResponseRecords(records, debouncedSearch, appliedFilters),
    [records, debouncedSearch, appliedFilters]
  );

  const handleOpenResponse = useCallback((record: SurveyResponseRecord) => {
    setIsPatientDetailsOpen(true);
    if (record.status === "New") {
      const openedRecord: SurveyResponseRecord = {
        ...record,
        status: "Opened",
      };
      setRecords((prev) =>
        prev.map((item) => (item.sNo === record.sNo ? openedRecord : item))
      );
      setSelectedResponse(openedRecord);
      return;
    }
    setSelectedResponse(record);
  }, []);

  const handleCreateTicket = () => {
    if (!selectedResponse) return;
    setIsCreateTicketOpen(true);
  };

  const handleMarkNotApplicable = () => {
    if (!selectedResponse) return;
    const updatedRecord: SurveyResponseRecord = {
      ...selectedResponse,
      na: "Yes",
    };
    setRecords((prev) =>
      prev.map((item) =>
        item.sNo === selectedResponse.sNo ? updatedRecord : item
      )
    );
    setSelectedResponse(null);
    toast.info(
      `${selectedResponse.patientName} marked as Not Applicable.`
    );
  };

  const totalRecords = filteredRecords.length;
  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const paginatedRecords = useMemo(() => {
    const startIndex = (safeCurrentPage - 1) * pageSize;
    return filteredRecords.slice(startIndex, startIndex + pageSize);
  }, [filteredRecords, safeCurrentPage, pageSize]);

  const handleExport = () => {
    const exportData = filteredRecords.map((r) => ({
      "S No": r.sNo,
      "Survey Name": r.surveyName,
      "Start Time": r.startTime,
      "Submitted Time": r.submittedTime,
      "Completed Time": r.completedTime,
      "NPS Rating": r.npsRating,
      "L1 Reason": r.l1Reason,
      "L2 Reason": r.l2Reason,
      "UHID No": r.uhidNo,
      "Global UHID No": r.globalUhidNo,
      "Patient Name": r.patientName,
      Department: r.department,
      "Phone Number": r.phoneNumber,
      "Bill No": r.billNo,
      "Survey Status": r.surveyStatus,
      "Invite ID": r.inviteId,
      "QR Location": r.qrLocation,
      Caution: r.caution ? "Yes" : "No",
      "CSAT Average": r.csatAverage,
      Status: r.status,
      NA: r.na,
      Verbatim: r.verbatim,
    }));
    exportToCsv(exportData, "survey-responses.csv");
    toast.success("Survey responses exported to CSV successfully.");
  };

  const columns = useMemo<ColumnDef<SurveyResponseRecord>[]>(
    () => [
      {
        accessorKey: "sNo",
        header: "S No",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-700">
            {row.original.sNo}
          </span>
        ),
      },
      {
        accessorKey: "surveyName",
        header: "Survey Name",
        cell: ({ row }) => (
          <span className="text-xs text-slate-700 font-medium whitespace-nowrap">
            {row.original.surveyName}
          </span>
        ),
      },
      {
        accessorKey: "startTime",
        header: "Start Time",
        sortingFn: (rowA, rowB) => {
          const a = normalizeSurveyResponseDayTime(rowA.original.startTime) ?? 0;
          const b = normalizeSurveyResponseDayTime(rowB.original.startTime) ?? 0;
          return a - b;
        },
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-600 whitespace-nowrap">
            {row.original.startTime}
          </span>
        ),
      },
      {
        accessorKey: "submittedTime",
        header: "Submitted Time",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-600 whitespace-nowrap">
            {row.original.submittedTime}
          </span>
        ),
      },
      {
        accessorKey: "completedTime",
        header: "Completed Time",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-600 whitespace-nowrap">
            {row.original.completedTime}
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
        accessorKey: "l1Reason",
        header: "L1 Reason",
        cell: ({ row }) => (
          <span className="text-xs text-slate-700 whitespace-nowrap">
            {row.original.l1Reason}
          </span>
        ),
      },
      {
        accessorKey: "l2Reason",
        header: "L2 Reason",
        cell: ({ row }) => (
          <span className="text-xs text-slate-700 whitespace-nowrap">
            {row.original.l2Reason}
          </span>
        ),
      },
      {
        accessorKey: "uhidNo",
        header: "UHID No",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-700">
            {row.original.uhidNo}
          </span>
        ),
      },
      {
        accessorKey: "globalUhidNo",
        header: "Global UHID No",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-700">
            {row.original.globalUhidNo}
          </span>
        ),
      },
      {
        accessorKey: "patientName",
        header: "Patient Name",
        cell: ({ row }) => (
          <span className="font-medium text-slate-800 whitespace-nowrap">
            {row.original.patientName}
          </span>
        ),
      },
      {
        accessorKey: "department",
        header: "Department",
        cell: ({ row }) => (
          <span className="text-xs text-slate-700 whitespace-nowrap">
            {row.original.department}
          </span>
        ),
      },
      {
        accessorKey: "phoneNumber",
        header: "Phone Number",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-700">
            {row.original.phoneNumber}
          </span>
        ),
      },
      {
        accessorKey: "billNo",
        header: "Bill No",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-700">
            {row.original.billNo}
          </span>
        ),
      },
      {
        accessorKey: "surveyStatus",
        header: "Survey Status",
        cell: ({ row }) => (
          <span className="text-xs font-medium text-slate-700 whitespace-nowrap">
            {row.original.surveyStatus}
          </span>
        ),
      },
      {
        accessorKey: "inviteId",
        header: "Invite ID",
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold text-slate-800">
            {row.original.inviteId}
          </span>
        ),
      },
      {
        accessorKey: "qrLocation",
        header: "QR Location",
        cell: ({ row }) => (
          <span className="text-xs text-slate-600 whitespace-nowrap">
            {row.original.qrLocation}
          </span>
        ),
      },
      {
        accessorKey: "caution",
        header: "Caution",
        cell: ({ row }) =>
          row.original.caution ? (
            <span
              className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-red-600 text-white"
              title="Caution"
              aria-label="Caution"
            >
              <AlertCircle className="w-3.5 h-3.5" />
            </span>
          ) : null,
      },
      {
        accessorKey: "csatAverage",
        header: "CSAT Average",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-700">
            {row.original.csatAverage}
          </span>
        ),
      },
      {
        id: "response",
        header: "Response",
        enableSorting: false,
        cell: ({ row }) => (
          <button
            type="button"
            onClick={() => handleOpenResponse(row.original)}
            className="text-xs font-medium text-blue-600 hover:text-blue-800 underline cursor-pointer"
          >
            View
          </button>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => (
          <span
            className={`inline-flex items-center px-2.5 py-0.5 rounded text-xs font-semibold border whitespace-nowrap ${getStatusBadgeClass(
              row.original.status
            )}`}
          >
            {row.original.status}
          </span>
        ),
      },
      {
        accessorKey: "na",
        header: "NA",
        cell: ({ row }) => (
          <span className="text-xs text-slate-600">{row.original.na}</span>
        ),
      },
      {
        accessorKey: "verbatim",
        header: "Verbatim",
        cell: ({ row }) => (
          <span
            className="block max-w-[220px] truncate text-xs text-slate-700"
            title={row.original.verbatim}
          >
            {row.original.verbatim}
          </span>
        ),
      },
    ],
    [handleOpenResponse]
  );

  const filterPanelContent = (
    <div className="space-y-4 text-xs">
      <div>
        <label
          htmlFor="sr-filter-uhid"
          className="block text-xs font-semibold text-slate-700 mb-1.5"
        >
          UHID No
        </label>
        <input
          id="sr-filter-uhid"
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
          htmlFor="sr-filter-bill"
          className="block text-xs font-semibold text-slate-700 mb-1.5"
        >
          Bill No
        </label>
        <input
          id="sr-filter-bill"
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
          htmlFor="sr-filter-patient"
          className="block text-xs font-semibold text-slate-700 mb-1.5"
        >
          Patient Name
        </label>
        <input
          id="sr-filter-patient"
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
          htmlFor="sr-filter-survey"
          className="block text-xs font-semibold text-slate-700 mb-1.5"
        >
          Survey Name
        </label>
        <select
          id="sr-filter-survey"
          className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-700 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 transition"
          value={draftFilters.surveyName}
          onChange={(e) =>
            setDraftFilters((prev) => ({ ...prev, surveyName: e.target.value }))
          }
        >
          <option value="">Select</option>
          {SURVEY_RESPONSE_NAME_OPTIONS.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor="sr-filter-survey-status"
          className="block text-xs font-semibold text-slate-700 mb-1.5"
        >
          Survey Status
        </label>
        <select
          id="sr-filter-survey-status"
          className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-700 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 transition"
          value={draftFilters.surveyStatus}
          onChange={(e) =>
            setDraftFilters((prev) => ({
              ...prev,
              surveyStatus: e.target.value,
            }))
          }
        >
          <option value="">Select</option>
          {SURVEY_RESPONSE_COMPLETION_OPTIONS.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor="sr-filter-status"
          className="block text-xs font-semibold text-slate-700 mb-1.5"
        >
          Status
        </label>
        <select
          id="sr-filter-status"
          className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-700 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 transition"
          value={draftFilters.status}
          onChange={(e) =>
            setDraftFilters((prev) => ({ ...prev, status: e.target.value }))
          }
        >
          <option value="">Select</option>
          {SURVEY_RESPONSE_STATUS_OPTIONS.map((option) => (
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
            id="sr-filter-start-date"
            value={draftFilters.startDate}
            onChange={(val) => {
              setDraftFilters((prev) => ({ ...prev, startDate: val }));
              setDateError(
                validateSurveyResponseDateRange(val, draftFilters.endDate)
              );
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
            id="sr-filter-end-date"
            value={draftFilters.endDate}
            onChange={(val) => {
              setDraftFilters((prev) => ({ ...prev, endDate: val }));
              setDateError(
                validateSurveyResponseDateRange(draftFilters.startDate, val)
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
    <>
      <section className="card bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        {/* Top Header matching My Request & Invite reference layout */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
          {/* Left: Icon Badge + Title + Subtitle */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100/60 shadow-xs">
              <List className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
                Survey Response
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                View and manage survey response records
              </p>
            </div>
          </div>

          {/* Right: Show/Hide Columns, Search & Action Toolbar */}
          <TableToolbarActions
            columns={columns}
            columnVisibility={columnVisibility}
            onColumnVisibilityChange={setColumnVisibility}
            searchValue={search}
            onSearchChange={setSearch}
            searchDelay={0}
            searchPlaceholder="Search Patient / UHID / Invite ID / Bill No / Survey"
            searchAllowClear
            isFilterOpen={isFilterPanelOpen}
            onOpenFilter={handleOpenFilterPanel}
            onCloseFilter={handleCloseFilterPanel}
            onApplyFilters={handleApplyFilters}
            onClearFilters={handleResetFilters}
            filterPanelTitle="Filter Survey Responses"
            filterPanelContent={filterPanelContent}
            hasActiveFilters={hasActiveFilters}
            activeFilterCount={activeFilterCount}
            onExport={handleExport}
            exportTitle="Export Survey Responses CSV"
            onPrint={() => window.print()}
            showFilterAction={true}
          />
        </div>

        {/* Reused DataTable Component */}
        <DataTable
          columns={columns}
          data={paginatedRecords}
          columnVisibility={columnVisibility}
          onColumnVisibilityChange={setColumnVisibility}
          stickyColumns={false}
          emptyMessage={
            debouncedSearch || hasActiveFilters
              ? "No survey responses match your search or filter criteria."
              : "No survey response records found."
          }
          tableClassName="tbl"
          headerClassName="bg-[#0B132B]"
          headCellClassName="text-xs font-semibold text-white tracking-normal py-3.5 px-4"
          cellClassName="py-3.5 px-4 text-xs border-b border-slate-100"
          rowClassName="hover:bg-slate-50/80 transition"
        />

        {/* Reused Pagination Component */}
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
              pageSizeOptions={SURVEY_RESPONSE_PAGE_SIZES}
            />
          </div>
        )}
      </section>

      {/* View Response CustomPanel (reused existing CustomPanel) */}
      <CustomPanel
        isOpen={Boolean(selectedResponse)}
        onClose={() => {
          setIsCreateTicketOpen(false);
          setSelectedResponse(null);
        }}
        disableEscapeClose={isCreateTicketOpen}
        title="View Response"
        width="700px"
        headerExtra={
          selectedResponse ? (
            <button
              type="button"
              onClick={handleCreateTicket}
              className="px-3.5 py-1.5 rounded-lg bg-[#08805e] hover:bg-[#066a4e] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
            >
              Create Ticket
            </button>
          ) : null
        }
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setSelectedResponse(null)}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleMarkNotApplicable}
              className="px-4 py-2 text-xs font-semibold text-white rounded-lg bg-[#08805e] hover:bg-[#066a4e] transition cursor-pointer shadow-xs"
            >
              Not Applicable
            </button>
          </div>
        }
      >
        {selectedResponse && (
          <div className="space-y-5 text-xs">
            {/* Collapsible Patient Details Card */}
            <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
              <button
                type="button"
                onClick={() => setIsPatientDetailsOpen((prev) => !prev)}
                aria-expanded={isPatientDetailsOpen}
                className="w-full flex items-center justify-between px-4 py-2.5 text-left hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <span className="text-xs font-semibold text-slate-800">
                  <span className="text-[#1861ae]">Patient Details</span>
                  {" - "}
                  {selectedResponse.surveyName}
                </span>
                {isPatientDetailsOpen ? (
                  <ChevronUp className="h-4 w-4 text-slate-500 shrink-0" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-500 shrink-0" />
                )}
              </button>

              {isPatientDetailsOpen && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 px-4 py-3 border-t border-slate-100 text-xs">
                  {[
                    ["Patient Name", selectedResponse.patientName || "-"],
                    ["Age/Gender", selectedResponse.ageGender || "-"],
                    ["UHID No", selectedResponse.uhidNo || "-"],
                    ["Global UHID", selectedResponse.globalUhidNo || "-"],
                    ["Department", selectedResponse.department || "-"],
                    ["Doctor", selectedResponse.doctor || "-"],
                    [
                      "Invoice Type",
                      selectedResponse.invoiceType ||
                        (selectedResponse.billNo.startsWith("IPB")
                          ? "IP Billing"
                          : selectedResponse.billNo
                            ? "OP Billing"
                            : "-"),
                    ],
                    ["Invoice No", selectedResponse.billNo || "-"],
                    ["Invoice Date", selectedResponse.invoiceDate || "-"],
                    ["Mobile No", selectedResponse.phoneNumber || "-"],
                    ["Email", selectedResponse.email || "-"],
                    [
                      "Visit Type",
                      selectedResponse.visitType ||
                        (selectedResponse.billNo.startsWith("IPB")
                          ? "IPD Visit"
                          : "New Visit"),
                    ],
                    ["L1 Reason", selectedResponse.l1Reason || "-"],
                    ["L2 Reason", selectedResponse.l2Reason || "-"],
                  ].map(([label, value]) => (
                    <div
                      key={label}
                      className="grid grid-cols-[100px_12px_1fr] items-baseline"
                    >
                      <span className="text-slate-500 font-medium">{label}</span>
                      <span className="text-slate-400">:</span>
                      <span
                        className="text-slate-800 font-medium truncate"
                        title={value}
                      >
                        {value}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Numbered Survey Questions & Answers */}
            <div className="space-y-4">
              {getSurveyResponseQuestions(selectedResponse).map((qa) => (
                <div key={qa.number} className="space-y-1.5">
                  <p className="text-xs font-semibold text-slate-700 leading-relaxed">
                    {qa.number}: {qa.question}
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {qa.answer}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </CustomPanel>

      {/* Create Ticket CustomPanel */}
      <CreateTicketPanel
        isOpen={isCreateTicketOpen}
        onClose={() => setIsCreateTicketOpen(false)}
        surveyResponse={selectedResponse}
      />
    </>
  );
};

export default SurveyResponseTable;
