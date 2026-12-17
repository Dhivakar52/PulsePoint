import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ColumnDef, VisibilityState } from "@tanstack/react-table";
import {
  AlertCircle,
  History,
  Loader2,
  RefreshCw,
  SquareChartGantt,
  Ticket,
} from "lucide-react";
import { isCancel } from "axios";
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
import {
  TicketRowDetailPanel,
  type DropdownIdValueOption,
} from "@/components/Ticket/TicketRowDetailPanel";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { DatePicker } from "@/components/ui/date-picker";
import {
  MultiSelect,
  SearchableSelect,
  type MultiSelectOption,
} from "@/components/ui/multi-select";
import { toast } from "@/components/ui/sonner";
import { DEFAULT_TENANT_ID } from "@/constants/requestActionConstants";
import { useDebouncedSearch } from "@/hooks/useDebouncedSearch";
import { getNpsBadgeVariant } from "@/lib/badgeUtils";
import {
  formatIsoToApiDDMMYYYY,
  mapSurveyQuestionDtos,
  mapSurveyResponseApiRecord,
} from "@/lib/surveyResponseHelpers";
import {
  buildFallbackSurveyResponseFromTicket,
  EMPTY_TICKET_SERVER_FILTERS,
  mapTicketApiRecord,
  mapTicketHistoryApiRecord,
  type TicketServerFilters,
} from "@/lib/ticketHelpers";
import {
  exportToCsv,
  parseDayTimestamp,
  validateDateRangeOrder,
} from "@/lib/utils";
import type {
  SurveyQuestionAnswer,
  SurveyResponseRecord,
} from "@/mocks/surveyResponse.mock";
import {
  TICKET_TYPE_OPTIONS,
  type TicketHistoryEntry,
  type TicketPriority,
  type TicketRecord,
  type TicketTypeOption,
} from "@/mocks/ticket.mock";
import {
  extractApiTotalCount,
  fetchOthersTickets,
  fetchPatientStatusMaster,
  fetchSurveyResponseData,
  fetchSurveyResponseList,
  fetchTicketsList,
  fetchTicketStatusHistory,
  fetchUserEmailById,
  updateSurveyResponseView,
} from "@/services/servicesApi";
import { useAuthStore } from "@/store/useAuthStore";

const TICKET_PAGE_SIZES = [5, 10, 20, 30];

const DEFAULT_TICKET_COLUMN_VISIBILITY: VisibilityState = {
  globalUhidNo: false,
  billNo: false,
  ticketCategory: false,
};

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

const getTicketStatusBadgeVariant = (status: string): BadgeVariant => {
  const lower = status.trim().toLowerCase();
  if (lower === "closed" || lower === "completed") return "success";
  if (lower === "in progress") return "info";
  if (lower === "delayed" || lower === "re-opened") return "danger";
  return "warning";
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
  const storeTenantId = useAuthStore((state) => state.tenantId);
  const authUserId = useAuthStore((state) => state.userId);
  const tenantId =
    storeTenantId != null && Number.isInteger(storeTenantId) && storeTenantId > 0
      ? storeTenantId
      : DEFAULT_TENANT_ID;

  const [records, setRecords] = useState<TicketRecord[]>([]);
  const [totalRecords, setTotalRecords] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [surveyOptions, setSurveyOptions] = useState<DropdownIdValueOption[]>([]);
  const [ticketStatusOptions, setTicketStatusOptions] = useState<
    MultiSelectOption[]
  >([]);
  const [editStatusOptions, setEditStatusOptions] = useState<
    DropdownIdValueOption[]
  >([]);
  const [priorityOptions, setPriorityOptions] = useState<DropdownIdValueOption[]>(
    [
      { id: "9", name: "Medium" },
      { id: "10", name: "High" },
      { id: "11", name: "Low" },
    ]
  );
  const [tenantOptions, setTenantOptions] = useState<DropdownIdValueOption[]>([]);
  const [userOptions, setUserOptions] = useState<DropdownIdValueOption[]>([]);

  const [search, setSearch] = useState("");
  const [appliedFilters, setAppliedFilters] = useState<TicketServerFilters>(
    EMPTY_TICKET_SERVER_FILTERS
  );

  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
  const [draftFilters, setDraftFilters] = useState<TicketServerFilters>(
    EMPTY_TICKET_SERVER_FILTERS
  );
  const [dateError, setDateError] = useState("");

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>(
    DEFAULT_TICKET_COLUMN_VISIBILITY
  );
  const [selectedTicketType, setSelectedTicketType] =
    useState<TicketTypeOption>("My Tickets");
  const [selectedTicketStatuses, setSelectedTicketStatuses] = useState<string[]>(
    []
  );

  // History Panel State
  const [selectedTicketHistory, setSelectedTicketHistory] =
    useState<TicketRecord | null>(null);
  const [historyEntries, setHistoryEntries] = useState<TicketHistoryEntry[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  // View Response / View Tickets Panel State
  const [selectedResponseTicket, setSelectedResponseTicket] =
    useState<TicketRecord | null>(null);
  const [linkedSurveyResponse, setLinkedSurveyResponse] =
    useState<SurveyResponseRecord | null>(null);
  const [responseQuestions, setResponseQuestions] = useState<
    SurveyQuestionAnswer[] | undefined
  >(undefined);
  const [isLoadingResponseDetail, setIsLoadingResponseDetail] = useState(false);
  const [responseDetailError, setResponseDetailError] = useState<string | null>(
    null
  );
  const [resolvedAssigneeEmail, setResolvedAssigneeEmail] = useState<string>("-");
  const [isMarkingNA, setIsMarkingNA] = useState(false);
  const [responsePanelSection, setResponsePanelSection] = useState<
    "response" | "tickets"
  >("response");
  const [responseDetailTab, setResponseDetailTab] =
    useState<SurveyResponseDetailTab>("patient-details");

  // Row Click Edit Panel State
  const [selectedRowTicket, setSelectedRowTicket] =
    useState<TicketRecord | null>(null);

  const listAbortRef = useRef<AbortController | null>(null);
  const historyAbortRef = useRef<AbortController | null>(null);
  const responseAbortRef = useRef<AbortController | null>(null);

  const ticketTypeOptions = useMemo<MultiSelectOption[]>(
    () =>
      TICKET_TYPE_OPTIONS.map((typeOption) => ({
        value: typeOption,
        label: typeOption,
      })),
    []
  );

  // Load Master Dropdowns
  useEffect(() => {
    const controller = new AbortController();

    const loadMaster = async () => {
      try {
        const master = await fetchPatientStatusMaster(
          {
            tenantId,
            userflag: 1,
            ticketCatId: 0,
            recordType: 1,
            referenceId: 0,
          },
          controller.signal
        );
        if (controller.signal.aborted) return;

        const allStatuses = (master.PatientStatus ?? [])
          .filter((item) => item.Id && item.Id !== "0" && item.Value)
          .map((item) => ({
            id: item.Id.trim(),
            name: item.Value.trim(),
          }));

        setTicketStatusOptions(
          allStatuses.map((s) => ({ value: s.id, label: s.name }))
        );
        // Delayed (ID 10) is system-computed and not manually selectable on edit
        setEditStatusOptions(allStatuses.filter((s) => s.id !== "10"));

        setSurveyOptions(
          (master.PatientDepartment ?? [])
            .filter((item) => item.Id && item.Id !== "0" && item.Value)
            .map((item) => ({ id: item.Id.trim(), name: item.Value.trim() }))
        );

        const priorities = (master.PatientPriority ?? [])
          .filter((item) => item.Id && item.Id !== "0" && item.Value)
          .map((item) => ({ id: item.Id.trim(), name: item.Value.trim() }));
        if (priorities.length > 0) setPriorityOptions(priorities);

        setTenantOptions(
          (master.LoadTenants ?? [])
            .filter((item) => item.Id && item.Id !== "0" && item.Value)
            .map((item) => ({ id: item.Id.trim(), name: item.Value.trim() }))
        );

        setUserOptions(
          (master.Users ?? [])
            .filter((item) => item.Id && item.Id !== "0" && item.Value)
            .map((item) => ({ id: item.Id.trim(), name: item.Value.trim() }))
        );
      } catch (error) {
        if (isCancel(error) || controller.signal.aborted) return;
        console.error("Failed to load ticket master dropdowns:", error);
      }
    };

    void loadMaster();
    return () => controller.abort();
  }, [tenantId]);

  const handleTicketTypeChange = useCallback((nextType: string) => {
    const resolvedType = (nextType as TicketTypeOption) || "My Tickets";
    setSelectedTicketType(resolvedType);
    if (resolvedType === "My Tickets") {
      setAppliedFilters((prev) =>
        prev.assignedToIds.length > 0 ? { ...prev, assignedToIds: [] } : prev
      );
      setDraftFilters((prev) =>
        prev.assignedToIds.length > 0 ? { ...prev, assignedToIds: [] } : prev
      );
    }
    setCurrentPage(1);
  }, []);

  const handleTicketStatusChange = useCallback((nextStatuses: string[]) => {
    setSelectedTicketStatuses(nextStatuses);
    setCurrentPage(1);
  }, []);

  const resetPage = useCallback(() => setCurrentPage(1), []);
  const debouncedSearch = useDebouncedSearch(search, resetPage, 300);

  const loadTickets = useCallback(async () => {
    listAbortRef.current?.abort();
    const controller = new AbortController();
    listAbortRef.current = controller;

    setIsLoading(true);
    setErrorMessage(null);

    const parsedTicketId = Number(appliedFilters.ticketNo.trim());
    const parsedUhid = Number(appliedFilters.uhidNo.trim());
    const parsedSurveyId = Number(appliedFilters.surveyId.trim());
    const commonParams = {
      searchText: debouncedSearch.trim() || undefined,
      patientTicketID:
        appliedFilters.ticketNo.trim() && Number.isInteger(parsedTicketId) && parsedTicketId > 0
          ? parsedTicketId
          : undefined,
      uhid:
        appliedFilters.uhidNo.trim() && Number.isFinite(parsedUhid) && parsedUhid > 0
          ? parsedUhid
          : undefined,
      billNo: appliedFilters.billNo.trim() || undefined,
      patientName: appliedFilters.patientName.trim() || undefined,
      surveyId:
        appliedFilters.surveyId && Number.isInteger(parsedSurveyId) && parsedSurveyId > 0
          ? parsedSurveyId
          : undefined,
      startDate: formatIsoToApiDDMMYYYY(appliedFilters.startDate) || undefined,
      endDate: formatIsoToApiDDMMYYYY(appliedFilters.endDate) || undefined,
      statusId:
        selectedTicketStatuses.length > 0
          ? selectedTicketStatuses.join(",")
          : undefined,
      pageNo: currentPage,
      recordCount: pageSize,
    };

    try {
      const apiRows =
        selectedTicketType === "My Tickets"
          ? await fetchTicketsList(
              {
                tenantId,
                assignedTo: authUserId ?? undefined,
                ...commonParams,
              },
              controller.signal
            )
          : await fetchOthersTickets(
              {
                userId: authUserId ?? 1,
                assignedTo:
                  appliedFilters.assignedToIds.length > 0
                    ? appliedFilters.assignedToIds.join(",")
                    : undefined,
                ...commonParams,
              },
              controller.signal
            );

      if (controller.signal.aborted) return;

      const mapped = apiRows.map((row, idx) =>
        mapTicketApiRecord(
          row,
          idx,
          currentPage,
          pageSize,
          selectedTicketType
        )
      );
      const total = extractApiTotalCount(apiRows, mapped.length);

      setRecords(mapped);
      setTotalRecords(total);
    } catch (error) {
      if (isCancel(error) || controller.signal.aborted) return;
      const msg =
        error instanceof Error && error.message.trim()
          ? error.message
          : "Unable to load tickets.";
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      if (!controller.signal.aborted) {
        setIsLoading(false);
      }
    }
  }, [
    tenantId,
    authUserId,
    selectedTicketType,
    debouncedSearch,
    appliedFilters,
    selectedTicketStatuses,
    currentPage,
    pageSize,
  ]);

  useEffect(() => {
    void loadTickets();
    return () => {
      listAbortRef.current?.abort();
    };
  }, [loadTickets]);

  const loadHistoryForTicket = useCallback(async (record: TicketRecord) => {
    const ticketIdNum = record.patientTicketId ?? Number(record.ticketNo);
    if (!Number.isInteger(ticketIdNum) || ticketIdNum <= 0) {
      setHistoryEntries([]);
      return;
    }

    historyAbortRef.current?.abort();
    const controller = new AbortController();
    historyAbortRef.current = controller;

    setIsLoadingHistory(true);
    setHistoryError(null);

    try {
      const rows = await fetchTicketStatusHistory(
        { patientTicketID: ticketIdNum, pageNo: 1, recordCount: 50 },
        controller.signal
      );
      if (controller.signal.aborted) return;
      setHistoryEntries(rows.map(mapTicketHistoryApiRecord));
    } catch (error) {
      if (isCancel(error) || controller.signal.aborted) return;
      const msg =
        error instanceof Error && error.message.trim()
          ? error.message
          : "Unable to load ticket history.";
      setHistoryError(msg);
    } finally {
      if (!controller.signal.aborted) {
        setIsLoadingHistory(false);
      }
    }
  }, []);

  const handleOpenHistory = useCallback(
    (record: TicketRecord) => {
      setSelectedTicketHistory(record);
      setHistoryEntries([]);
      void loadHistoryForTicket(record);
    },
    [loadHistoryForTicket]
  );

  const loadResponseDetailForTicket = useCallback(
    async (record: TicketRecord) => {
      responseAbortRef.current?.abort();
      const controller = new AbortController();
      responseAbortRef.current = controller;

      setLinkedSurveyResponse(buildFallbackSurveyResponseFromTicket(record));
      setResponseQuestions(undefined);
      setResponseDetailError(null);
      setResolvedAssigneeEmail(record.assigneeEmail || "-");

      if (record.assignedToId && record.assignedToId > 0 && !record.assigneeEmail) {
        void fetchUserEmailById(record.assignedToId, controller.signal)
          .then((email) => {
            if (!controller.signal.aborted && email) {
              setResolvedAssigneeEmail(email);
            }
          })
          .catch(() => {});
      }

      if (!record.patientSurveyId || record.patientSurveyId <= 0) {
        setResponseQuestions([]);
        setIsLoadingResponseDetail(false);
        return;
      }

      setIsLoadingResponseDetail(true);
      try {
        const [respRows, qaDtos] = await Promise.all([
          fetchSurveyResponseList(
            {
              tenantId: record.tenantId ?? tenantId,
              patientTicketID: record.patientTicketId,
              pageNo: 1,
              recordCount: 1,
            },
            controller.signal
          ).catch(() => []),
          fetchSurveyResponseData(record.patientSurveyId, controller.signal),
        ]);

        if (controller.signal.aborted) return;

        if (respRows.length > 0) {
          setLinkedSurveyResponse(mapSurveyResponseApiRecord(respRows[0], 0, 1, 1));
        }
        setResponseQuestions(mapSurveyQuestionDtos(qaDtos));
      } catch (error) {
        if (isCancel(error) || controller.signal.aborted) return;
        const msg =
          error instanceof Error && error.message.trim()
            ? error.message
            : "Unable to load response details.";
        setResponseDetailError(msg);
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingResponseDetail(false);
        }
      }
    },
    [tenantId]
  );

  const handleOpenResponse = useCallback(
    (record: TicketRecord) => {
      setResponsePanelSection("response");
      setResponseDetailTab("patient-details");
      setSelectedResponseTicket(record);
      void loadResponseDetailForTicket(record);
    },
    [loadResponseDetailForTicket]
  );

  const handleCloseResponsePanel = useCallback(() => {
    responseAbortRef.current?.abort();
    setSelectedResponseTicket(null);
    setLinkedSurveyResponse(null);
    setResponseQuestions(undefined);
    setResponseDetailError(null);
  }, []);

  const handleMarkResponseNotApplicable = useCallback(async () => {
    if (!selectedResponseTicket || isMarkingNA) return;
    if (!selectedResponseTicket.patientSurveyId) {
      toast.info(`${selectedResponseTicket.ticketNo} marked as Not Applicable.`);
      handleCloseResponsePanel();
      return;
    }

    setIsMarkingNA(true);
    try {
      await updateSurveyResponseView(
        selectedResponseTicket.patientSurveyId,
        3,
        authUserId ?? undefined
      );
      toast.info(`Ticket ${selectedResponseTicket.ticketNo} marked as Not Applicable.`);
      handleCloseResponsePanel();
      void loadTickets();
    } catch (error) {
      const msg =
        error instanceof Error && error.message
          ? error.message
          : "Failed to mark ticket as Not Applicable.";
      toast.error(msg);
    } finally {
      setIsMarkingNA(false);
    }
  }, [selectedResponseTicket, isMarkingNA, authUserId, handleCloseResponsePanel, loadTickets]);

  const activeFilterCount =
    (appliedFilters.ticketNo.trim() ? 1 : 0) +
    (appliedFilters.uhidNo.trim() ? 1 : 0) +
    (appliedFilters.billNo.trim() ? 1 : 0) +
    (appliedFilters.patientName.trim() ? 1 : 0) +
    (selectedTicketType === "Other Tickets" &&
    appliedFilters.assignedToIds.length > 0
      ? 1
      : 0) +
    (appliedFilters.surveyId ? 1 : 0) +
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
    const validationError = validateDateRangeOrder(
      draftFilters.startDate,
      draftFilters.endDate
    );
    if (validationError) {
      setDateError(validationError);
      return;
    }

    setDateError("");
    setAppliedFilters({
      ticketNo: draftFilters.ticketNo.trim(),
      uhidNo: draftFilters.uhidNo.trim(),
      billNo: draftFilters.billNo.trim(),
      patientName: draftFilters.patientName.trim(),
      assignedToIds:
        selectedTicketType === "Other Tickets"
          ? draftFilters.assignedToIds
          : [],
      surveyId: draftFilters.surveyId,
      startDate: draftFilters.startDate,
      endDate: draftFilters.endDate,
    });
    setCurrentPage(1);
    setIsFilterPanelOpen(false);
    toast.success("Filters applied successfully.");
  };

  const handleResetFilters = () => {
    setDateError("");
    setDraftFilters(EMPTY_TICKET_SERVER_FILTERS);
    setAppliedFilters(EMPTY_TICKET_SERVER_FILTERS);
    setCurrentPage(1);
    setIsFilterPanelOpen(false);
    toast.info("Filters cleared.");
  };

  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const handleExport = () => {
    if (records.length === 0) {
      toast.info("No ticket records available to export.");
      return;
    }
    const exportData = records.map((r) => ({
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
            {row.original.uhidNo || "-"}
          </span>
        ),
      },
      {
        accessorKey: "globalUhidNo",
        header: "Global UHID No",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-600 whitespace-nowrap">
            {row.original.globalUhidNo || "-"}
          </span>
        ),
      },
      {
        accessorKey: "billNo",
        header: "Bill No",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-600 whitespace-nowrap">
            {row.original.billNo || "-"}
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
          const a = parseDayTimestamp(rowA.original.raisedOn) ?? 0;
          const b = parseDayTimestamp(rowB.original.raisedOn) ?? 0;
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
          const a = parseDayTimestamp(rowA.original.deadLine) ?? 0;
          const b = parseDayTimestamp(rowB.original.deadLine) ?? 0;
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
            setDateError(validateDateRangeOrder(val, draftFilters.endDate));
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
            setDateError(validateDateRangeOrder(draftFilters.startDate, val));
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

      {selectedTicketType === "Other Tickets" && (
        <div>
          <label
            htmlFor="ticket-filter-assigned-to"
            className="block text-xs font-semibold text-slate-700 mb-1.5"
          >
            Assigned To
          </label>
          <MultiSelect
            id="ticket-filter-assigned-to"
            options={userOptions.map((u) => ({ value: u.id, label: u.name }))}
            value={draftFilters.assignedToIds}
            onChange={(nextIds) =>
              setDraftFilters((prev) => ({ ...prev, assignedToIds: nextIds }))
            }
            placeholder="Please Select"
            searchPlaceholder="Search users"
            searchAriaLabel="Search assigned users"
            selectAllLabel="Select all"
            emptyMessage="No users found."
            maxVisibleBadges={1}
            className="min-h-[34px] border-slate-300 hover:border-slate-400 text-xs"
          />
        </div>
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
          value={draftFilters.surveyId}
          onChange={(e) =>
            setDraftFilters((prev) => ({ ...prev, surveyId: e.target.value }))
          }
        >
          <option value="">Select</option>
          {surveyOptions.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name}
            </option>
          ))}
        </select>
      </div>
    </FilterGrid>
  );

  return (
    <>
      <section className="card bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        {/* Top Header */}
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
                  <div className="w-[128px]">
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
            defaultColumnVisibility={DEFAULT_TICKET_COLUMN_VISIBILITY}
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
              onClick={() => void loadTickets()}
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
            data={records}
            isLoading={isLoading}
            onRowClick={(record) => setSelectedRowTicket(record)}
            columnVisibility={columnVisibility}
            onColumnVisibilityChange={setColumnVisibility}
            stickyColumns={false}
            emptyMessage={
              isLoading
                ? "Loading tickets..."
                : debouncedSearch ||
                    hasActiveFilters ||
                    selectedTicketStatuses.length > 0
                  ? "No matching records found"
                  : selectedTicketType === "My Tickets"
                    ? "No tickets assigned to you."
                    : "No ticket records found."
            }
            tableClassName="tbl"
            headerClassName="bg-[#0B132B]"
            headCellClassName="text-xs font-semibold text-white tracking-normal py-3.5 px-4"
            cellClassName="py-3.5 px-4 text-xs border-b border-slate-100"
            rowClassName="hover:bg-slate-50/80 transition cursor-pointer"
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
              pageSizeOptions={TICKET_PAGE_SIZES}
            />
          </div>
        )}
      </section>

      {/* Ticket History CustomPanel */}
      <CustomPanel
        isOpen={Boolean(selectedTicketHistory)}
        onClose={() => {
          historyAbortRef.current?.abort();
          setSelectedTicketHistory(null);
        }}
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
              onClick={() => {
                historyAbortRef.current?.abort();
                setSelectedTicketHistory(null);
              }}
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
                ["UHID No", selectedTicketHistory.uhidNo || "-"],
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

              {isLoadingHistory ? (
                <div className="flex items-center justify-center gap-2 py-8 text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin text-[#08805e]" />
                  <span>Loading status history...</span>
                </div>
              ) : historyError ? (
                <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 flex items-center justify-between gap-2 text-rose-700">
                  <span className="flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{historyError}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => void loadHistoryForTicket(selectedTicketHistory)}
                    className="inline-flex items-center gap-1 rounded border border-rose-300 bg-white px-2 py-0.5 text-[11px] font-semibold hover:bg-rose-100 cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>Retry</span>
                  </button>
                </div>
              ) : historyEntries.length === 0 ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-center text-slate-500">
                  No history entries found for this ticket.
                </div>
              ) : (
                <div className="relative pl-6 space-y-5 border-l-2 border-slate-200 ml-2">
                  {historyEntries.map((entry) => (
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
              )}
            </div>
          </div>
        )}
      </CustomPanel>

      {/* Response & View Tickets CustomPanel */}
      <CustomPanel
        isOpen={Boolean(selectedResponseTicket)}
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
              className={`pb-1 text-sm font-semibold transition-colors border-b-2 cursor-pointer ${
                responsePanelSection === "response"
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
              className={`pb-1 text-sm font-semibold transition-colors border-b-2 cursor-pointer ${
                responsePanelSection === "tickets"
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
                onClick={() => void handleMarkResponseNotApplicable()}
                disabled={isMarkingNA}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white rounded-lg bg-[#08805e] hover:bg-[#066a4e] transition cursor-pointer shadow-xs disabled:opacity-60"
              >
                {isMarkingNA && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {isMarkingNA ? "Updating..." : "Not Applicable"}
              </button>
            )}
          </div>
        }
      >
        <RecordDetailPanelContent
          isLoading={false}
          error={null}
          isEmpty={!selectedResponseTicket}
          emptyMessage="No response details found for the selected ticket."
        >
          {selectedResponseTicket &&
            responsePanelSection === "response" &&
            linkedSurveyResponse && (
              <SurveyResponseDetailTabs
                record={linkedSurveyResponse}
                activeTab={responseDetailTab}
                onTabChange={setResponseDetailTab}
                questions={responseQuestions}
                isLoadingQuestions={isLoadingResponseDetail}
                questionsError={responseDetailError}
                onRetryQuestions={() =>
                  void loadResponseDetailForTicket(selectedResponseTicket)
                }
              />
            )}

          {selectedResponseTicket && responsePanelSection === "tickets" && (
            <div className="space-y-4 text-xs animate-in fade-in-0 duration-200">
              {/* Ticket No display row */}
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
                  value={selectedResponseTicket.ticketNo}
                  onChange={() => {}}
                  disabled
                  aria-disabled="true"
                  className="w-full sm:w-64 text-xs py-2 px-3 rounded-lg border border-slate-200 bg-slate-100 font-medium text-slate-600 cursor-not-allowed opacity-90"
                >
                  <option value={selectedResponseTicket.ticketNo}>
                    {selectedResponseTicket.ticketNo}
                  </option>
                </select>
              </div>

              {/* Ticket Metadata & Description */}
              <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
                <div className="flex items-center justify-between px-4 py-3 bg-slate-50/80 border-b border-slate-200">
                  <h3 className="text-xs font-semibold text-slate-800">
                    <span className="text-[#08805e]">Ticket Details</span>
                    {" - "}
                    {selectedResponseTicket.ticketNo}
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4">
                  {[
                    {
                      label: "UHID No",
                      content: (
                        <span className="text-xs font-semibold text-slate-800 font-mono">
                          {selectedResponseTicket.uhidNo || "-"}
                        </span>
                      ),
                    },
                    {
                      label: "Bill No",
                      content: (
                        <span className="text-xs font-semibold text-slate-800 font-mono">
                          {selectedResponseTicket.billNo || "-"}
                        </span>
                      ),
                    },
                    {
                      label: "Priority",
                      content: (
                        <Badge
                          variant={getPriorityBadgeVariant(
                            selectedResponseTicket.priority
                          )}
                        >
                          {selectedResponseTicket.priority}
                        </Badge>
                      ),
                    },
                    {
                      label: "Ticket Category",
                      content: (
                        <span className="text-xs font-semibold text-slate-800 break-words">
                          {selectedResponseTicket.ticketCategory || "-"}
                        </span>
                      ),
                    },
                    {
                      label: "Assigned To",
                      content: (
                        <span className="text-xs font-semibold text-slate-800">
                          {selectedResponseTicket.assignedTo || "-"}
                        </span>
                      ),
                    },
                    {
                      label: "Email",
                      content: (
                        <span
                          className="text-xs font-semibold text-slate-800 break-all"
                          title={resolvedAssigneeEmail}
                        >
                          {resolvedAssigneeEmail || "-"}
                        </span>
                      ),
                    },
                    {
                      label: "Deadline",
                      content: (
                        <span className="text-xs font-semibold text-slate-800 font-mono">
                          {selectedResponseTicket.deadLine || "-"}
                        </span>
                      ),
                    },
                    {
                      label: "Status",
                      content: (
                        <Badge
                          variant={getTicketStatusBadgeVariant(
                            selectedResponseTicket.status
                          )}
                        >
                          {selectedResponseTicket.status}
                        </Badge>
                      ),
                    },
                    {
                      label: "Description",
                      fullWidth: true,
                      content: (
                        <p className="text-xs font-medium text-slate-700 leading-relaxed break-words">
                          {selectedResponseTicket.response || "-"}
                        </p>
                      ),
                    },
                  ].map((field) => (
                    <div
                      key={field.label}
                      className={`rounded-md border border-slate-100 bg-slate-50/50 px-3 py-2.5 flex flex-col items-start gap-1${
                        field.fullWidth ? " sm:col-span-2" : ""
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
        ticketType={selectedTicketType}
        priorityOptions={priorityOptions}
        statusOptions={editStatusOptions}
        tenantOptions={tenantOptions}
        userOptions={userOptions}
        onClose={() => {
          const wasAssigned = selectedRowTicket?.statusId === 1;
          setSelectedRowTicket(null);
          if (wasAssigned) {
            void loadTickets();
          }
        }}
        onSaveTicket={() => {
          void loadTickets();
        }}
      />
    </>
  );
};

export default TicketTable;
