import React, { useCallback, useMemo, useRef, useState } from "react";
import type { ColumnDef, VisibilityState } from "@tanstack/react-table";
import { AlertCircle, List, Loader2, SquareChartGantt } from "lucide-react";
import { ActionMenu } from "@/common/ActionMenu";
import { CustomPanel } from "@/common/CustomPanel";
import { DataTable } from "@/common/Datatable";
import { FilterGrid } from "@/common/FilterGrid";
import { Pagination } from "@/common/Pagination";
import { TableToolbarActions } from "@/common/TableToolbarActions";
import { RecordDetailPanelContent } from "@/components/shared/RecordDetailPanelContent";
import { TruncatedText } from "@/components/shared/TruncatedText";
import { CreateTicketPanel } from "@/components/SurveyResponse/CreateTicketPanel";
import {
  SurveyResponseDetailTabs,
  type SurveyResponseDetailTab,
} from "@/components/SurveyResponse/SurveyResponseDetailTabs";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { Tooltip } from "@/components/ui/tooltip";
import { DatePicker } from "@/components/ui/date-picker";
import {
  MultiSelect,
  type MultiSelectOption,
} from "@/components/ui/multi-select";
import { toast } from "@/components/ui/sonner";
import { useDebouncedSearch } from "@/hooks/useDebouncedSearch";
import { useRecordDetailLoader } from "@/hooks/useRecordDetailLoader";
import { getNpsBadgeVariant } from "@/lib/badgeUtils";
import { fetchSurveyResponseRecordById } from "@/lib/recordDetailHelpers";
import { exportToCsv } from "@/lib/utils";
import {
  applyPersistedSurveyResponseStatuses,
  persistSurveyResponseStatus,
  updateSurveyResponseStatus,
} from "@/services/servicesApi";
import {
  EMPTY_SURVEY_RESPONSE_FILTERS,
  SURVEY_RESPONSE_COMPLETION_OPTIONS,
  SURVEY_RESPONSE_NAME_OPTIONS,
  SURVEY_RESPONSE_RECORDS,
  SURVEY_RESPONSE_STATUS_OPTIONS,
  SURVEY_RESPONSE_TICKET_STATUS_OPTIONS,
  filterSurveyResponseRecords,
  normalizeSurveyResponseDayTime,
  validateSurveyResponseDateRange,
  type SurveyResponseFilterValues,
  type SurveyResponseRecord,
} from "@/mocks/surveyResponse.mock";

const SURVEY_RESPONSE_PAGE_SIZES = [5, 10, 20, 30];

const isSurveyResponseOpen = (status: string): boolean =>
  status === "Opened" || status === "Open";

const getSurveyCompletionStatusDisplay = (
  status: string
): { shortLabel: string; fullLabel: string; variant: BadgeVariant } => {
  const normalized = status.replace(/[\s-]+/g, "").toLowerCase();
  if (normalized === "fullycompleted") {
    return {
      shortLabel: "FC",
      fullLabel: "Fully Completed",
      variant: "success",
    };
  }
  if (normalized === "partiallycompleted") {
    return {
      shortLabel: "PC",
      fullLabel: "Partially Completed",
      variant: "warning",
    };
  }
  return {
    shortLabel: status,
    fullLabel: status,
    variant: "secondary",
  };
};

const SurveyResponseTable: React.FC = () => {
  const [records, setRecords] = useState<SurveyResponseRecord[]>(() =>
    applyPersistedSurveyResponseStatuses(SURVEY_RESPONSE_RECORDS)
  );
  const recordsRef = useRef(records);
  recordsRef.current = records;
  const [search, setSearch] = useState("");
  const [appliedFilters, setAppliedFilters] =
    useState<SurveyResponseFilterValues>(EMPTY_SURVEY_RESPONSE_FILTERS);

  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
  const [draftFilters, setDraftFilters] = useState<SurveyResponseFilterValues>(
    EMPTY_SURVEY_RESPONSE_FILTERS
  );
  const [dateError, setDateError] = useState("");

  const loadResponseById = useCallback(
    async (sNo: number): Promise<SurveyResponseRecord | null> => {
      const record = await fetchSurveyResponseRecordById(
        sNo,
        recordsRef.current
      );
      if (record && record.status === "New") {
        const openedRecord: SurveyResponseRecord = {
          ...record,
          status: "Opened",
        };
        setRecords((prev) =>
          prev.map((item) => (item.sNo === record.sNo ? openedRecord : item))
        );
        try {
          persistSurveyResponseStatus(record.sNo, "Opened");
        } catch (error) {
          console.warn("Failed to persist Opened status:", error);
        }
        return openedRecord;
      }
      return record;
    },
    []
  );

  const responseDetailLoader = useRecordDetailLoader<
    SurveyResponseRecord,
    number
  >(loadResponseById);
  const selectedResponse = responseDetailLoader.data;
  const setSelectedResponse = responseDetailLoader.setData;
  const closeResponsePanel = responseDetailLoader.close;
  const [activeViewTab, setActiveViewTab] =
    useState<SurveyResponseDetailTab>("patient-details");
  const [isCreateTicketOpen, setIsCreateTicketOpen] = useState(false);
  const [markingAsNewSNo, setMarkingAsNewSNo] = useState<number | null>(null);
  const markingSNoRef = useRef<number | null>(null);

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});
  const [selectedTicketStatuses, setSelectedTicketStatuses] = useState<string[]>(
    []
  );

  const ticketStatusOptions = useMemo<MultiSelectOption[]>(
    () =>
      SURVEY_RESPONSE_TICKET_STATUS_OPTIONS.map((ticketStatus) => ({
        value: ticketStatus,
        label: ticketStatus,
      })),
    []
  );

  const handleTicketStatusChange = useCallback((nextStatuses: string[]) => {
    setSelectedTicketStatuses(nextStatuses);
    setCurrentPage(1);
  }, []);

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
      filterSurveyResponseRecords(records, debouncedSearch, {
        ...appliedFilters,
        ticketStatuses: selectedTicketStatuses,
      }),
    [records, debouncedSearch, appliedFilters, selectedTicketStatuses]
  );

  const handleOpenResponse = useCallback(
    (record: SurveyResponseRecord) => {
      setActiveViewTab("patient-details");
      responseDetailLoader.openById(record.sNo);
    },
    [responseDetailLoader]
  );

  const handleMarkAsNew = async () => {
    if (!selectedResponse || markingSNoRef.current !== null) return;
    if (!isSurveyResponseOpen(selectedResponse.status)) return;

    const targetRecord = selectedResponse;
    markingSNoRef.current = targetRecord.sNo;
    setMarkingAsNewSNo(targetRecord.sNo);

    try {
      await updateSurveyResponseStatus({
        sNo: targetRecord.sNo,
        inviteId: targetRecord.inviteId,
        status: "New",
      });

      setRecords((prev) =>
        prev.map((item) =>
          item.sNo === targetRecord.sNo ? { ...item, status: "New" } : item
        )
      );
      setSelectedResponse((prev) =>
        prev && prev.sNo === targetRecord.sNo ? { ...prev, status: "New" } : prev
      );
      toast.success(`Status updated to New for ${targetRecord.patientName}.`);
    } catch (error) {
      const message =
        error instanceof Error && error.message
          ? error.message
          : "Failed to mark survey response as New.";
      toast.error(message);
    } finally {
      markingSNoRef.current = null;
      setMarkingAsNewSNo(null);
    }
  };

  const isMarkingSelectedResponse =
    selectedResponse !== null && markingAsNewSNo === selectedResponse.sNo;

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
    closeResponsePanel();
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
        accessorKey: "l1Reason",
        header: "L1 Reason",
        cell: ({ row }) => (
          <TruncatedText
            text={row.original.l1Reason}
            maxWidthClassName="max-w-[160px]"
          />
        ),
      },
      {
        accessorKey: "l2Reason",
        header: "L2 Reason",
        cell: ({ row }) => (
          <TruncatedText
            text={row.original.l2Reason}
            maxWidthClassName="max-w-[160px]"
          />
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
        cell: ({ row }) => {
          const { shortLabel, fullLabel, variant } =
            getSurveyCompletionStatusDisplay(row.original.surveyStatus);
          return (
            <Tooltip content={fullLabel}>
              <Badge variant={variant} className="cursor-default">
                {shortLabel}
              </Badge>
            </Tooltip>
          );
        },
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

      // {
      //   id: "response",
      //   header: "Response",
      //   enableSorting: false,
      //   cell: ({ row }) => (
      //     <button
      //       type="button"
      //       onClick={() => handleOpenResponse(row.original)}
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
          <Badge
            variant={
              isSurveyResponseOpen(row.original.status) ? "success" : "warning"
            }
          >
            {row.original.status}
          </Badge>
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
          <TruncatedText
            text={row.original.verbatim}
            maxWidthClassName="max-w-[220px]"
          />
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
            ]}
          />
        ),
      },
    ],
    [handleOpenResponse]
  );

  const filterPanelContent = (
    <FilterGrid className="text-xs">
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
      </div>

      {dateError && (
        <p className="sm:col-span-2 text-[11px] text-rose-600 font-medium">
          {dateError}
        </p>
      )}
    </FilterGrid>
  );

  return (
    <>
      <section className="card bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        {/* Top Header matching My Request & Invite reference layout */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col 2xl:flex-row 2xl:items-center 2xl:justify-between gap-4">
          {/* Left: Icon Badge + Title + Subtitle */}
          <div className="flex items-center gap-3 min-w-0 2xl:shrink-0">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100/60 shadow-xs">
              <List className="w-5 h-5 text-blue-600" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
                Survey Response
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                View and manage survey response records
              </p>
            </div>
          </div>

          {/* Right: Ticket Status, Show/Hide Columns, Search & Action Toolbar */}
          <TableToolbarActions
            className="xl:w-full xl:justify-start 2xl:w-auto 2xl:justify-end"
            beforeColumnVisibilityActions={
              <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap max-w-full shrink-0">
                <label
                  htmlFor="sr-ticket-status-filter"
                  className="text-xs font-semibold text-slate-700 whitespace-nowrap"
                >
                  Ticket Status :
                </label>
                <div className="w-44 sm:w-48 max-w-full">
                  <MultiSelect
                    id="sr-ticket-status-filter"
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
            }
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
            debouncedSearch || hasActiveFilters || selectedTicketStatuses.length > 0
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
        isOpen={responseDetailLoader.isOpen}
        onClose={() => {
          setIsCreateTicketOpen(false);
          closeResponsePanel();
        }}
        disableEscapeClose={isCreateTicketOpen}
        title="View Response"
        width="700px"
        headerExtra={
          selectedResponse ? (
            <div className="flex items-center gap-2.5">
              <Badge
                variant={
                  isSurveyResponseOpen(selectedResponse.status)
                    ? "success"
                    : "warning"
                }
                aria-label={`Status: ${selectedResponse.status}`}
                className="shrink-0"
              >
                {selectedResponse.status}
              </Badge>
              <button
                type="button"
                onClick={handleCreateTicket}
                className="px-3.5 py-1.5 rounded-lg bg-[#08805e] hover:bg-[#066a4e] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer whitespace-nowrap"
              >
                Create Ticket
              </button>
            </div>
          ) : null
        }
        footer={
          <div className="flex items-center justify-end gap-2.5">
            {selectedResponse &&
              isSurveyResponseOpen(selectedResponse.status) && (
                <button
                  type="button"
                  onClick={() => void handleMarkAsNew()}
                  disabled={isMarkingSelectedResponse}
                  aria-busy={isMarkingSelectedResponse}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white rounded-lg bg-[#047457] hover:bg-[#134e8c] transition disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer shadow-xs"
                >
                  {isMarkingSelectedResponse && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  {isMarkingSelectedResponse ? "Updating..." : "Mark as New"}
                </button>
              )}
            <button
              type="button"
              onClick={closeResponsePanel}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition cursor-pointer"
            >
              Close
            </button>
            {selectedResponse && (
              <button
                type="button"
                onClick={handleMarkNotApplicable}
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
          isEmpty={!selectedResponse}
          emptyMessage="No survey response details found for the selected record."
          onRetry={responseDetailLoader.retry}
        >
          {selectedResponse && (
            <SurveyResponseDetailTabs
              record={selectedResponse}
              activeTab={activeViewTab}
              onTabChange={setActiveViewTab}
            />
          )}
        </RecordDetailPanelContent>
      </CustomPanel>

      {/* Create Ticket CustomPanel */}
      <CreateTicketPanel
        isOpen={isCreateTicketOpen}
        onClose={() => setIsCreateTicketOpen(false)}
        surveyResponse={selectedResponse}
        onSubmitted={() => {
          if (!selectedResponse) return;
          setRecords((prev) =>
            prev.map((item) =>
              item.sNo === selectedResponse.sNo && !item.ticketStatus
                ? { ...item, ticketStatus: "Assigned" }
                : item
            )
          );
          setSelectedResponse((prev) =>
            prev && !prev.ticketStatus
              ? { ...prev, ticketStatus: "Assigned" }
              : prev
          );
        }}
      />
    </>
  );
};

export default SurveyResponseTable;
