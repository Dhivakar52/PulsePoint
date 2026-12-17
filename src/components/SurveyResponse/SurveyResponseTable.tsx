import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { addMonths, format, isValid, parse } from "date-fns";
import type { ColumnDef, VisibilityState } from "@tanstack/react-table";
import {
  AlertCircle,
  CheckCircle2,
  List,
  Loader2,
  RefreshCw,
  SquareChartGantt,
  X,
} from "lucide-react";
import { isCancel } from "axios";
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
import { DEFAULT_TENANT_ID } from "@/constants/requestActionConstants";
import { useDebouncedSearch } from "@/hooks/useDebouncedSearch";
import { getNpsBadgeVariant } from "@/lib/badgeUtils";
import {
  createDefaultSurveyResponseFilters,
  formatIsoToApiDDMMYYYY,
  mapSurveyQuestionDtos,
  mapSurveyResponseApiRecord,
  QR_SURVEY_ID,
  SURVEY_COMPLETION_FILTER_OPTIONS,
  SURVEY_REVIEW_STATUS_OPTIONS,
  type SurveyResponseServerFilters,
} from "@/lib/surveyResponseHelpers";
import { exportWorkbookXlsx, parseDayTimestamp, validateDateRangeOrder } from "@/lib/utils";
import type {
  SurveyQuestionAnswer,
  SurveyResponseRecord,
} from "@/mocks/surveyResponse.mock";
import {
  exportSurveyResponse,
  extractApiTotalCount,
  fetchPatientStatusMaster,
  fetchSurveyResponseData,
  fetchSurveyResponseList,
  updateSurveyResponseView,
} from "@/services/servicesApi";
import { useAuthStore } from "@/store/useAuthStore";

const SURVEY_RESPONSE_PAGE_SIZES = [5, 10, 20, 30];

const DEFAULT_SURVEY_RESPONSE_COLUMN_VISIBILITY: VisibilityState = {
  submittedTime: false,
  completedTime: false,
  l2Reason: false,
  globalUhidNo: false,
  phoneNumber: false,
  billNo: false,
  inviteId: false,
  qrLocation: false,
  na: false,
  verbatim: false,
};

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
  if (normalized === "started") {
    return {
      shortLabel: "ST",
      fullLabel: "Started",
      variant: "secondary",
    };
  }
  return {
    shortLabel: status,
    fullLabel: status,
    variant: "secondary",
  };
};

const SurveyResponseTable: React.FC = () => {
  const storeTenantId = useAuthStore((state) => state.tenantId);
  const authUserId = useAuthStore((state) => state.userId);
  const tenantId =
    storeTenantId != null && Number.isInteger(storeTenantId) && storeTenantId > 0
      ? storeTenantId
      : DEFAULT_TENANT_ID;

  const [records, setRecords] = useState<SurveyResponseRecord[]>([]);
  const [totalRecords, setTotalRecords] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [surveyOptions, setSurveyOptions] = useState<MultiSelectOption[]>([]);
  const [qrLocationOptions, setQrLocationOptions] = useState<
    MultiSelectOption[]
  >([]);
  const [ticketStatusOptions, setTicketStatusOptions] = useState<
    MultiSelectOption[]
  >([]);

  const [search, setSearch] = useState("");
  const [appliedFilters, setAppliedFilters] =
    useState<SurveyResponseServerFilters>(() =>
      createDefaultSurveyResponseFilters(2)
    );

  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
  const [draftFilters, setDraftFilters] = useState<SurveyResponseServerFilters>(
    () => createDefaultSurveyResponseFilters(2)
  );
  const [dateError, setDateError] = useState("");

  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [selectedResponse, setSelectedResponse] =
    useState<SurveyResponseRecord | null>(null);
  const [detailQuestions, setDetailQuestions] = useState<
    SurveyQuestionAnswer[] | undefined
  >(undefined);
  const [isLoadingQuestions, setIsLoadingQuestions] = useState(false);
  const [questionsError, setQuestionsError] = useState<string | null>(null);
  const [activeViewTab, setActiveViewTab] =
    useState<SurveyResponseDetailTab>("patient-details");
  const [isCreateTicketOpen, setIsCreateTicketOpen] = useState(false);

  const [markingAsNewSNo, setMarkingAsNewSNo] = useState<number | null>(null);
  const [isMarkingNA, setIsMarkingNA] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const markingSNoRef = useRef<number | null>(null);
  const [ticketSuccessBanner, setTicketSuccessBanner] = useState<string | null>(
    null
  );
  const [highlightedPatientSurveyId, setHighlightedPatientSurveyId] = useState<
    number | null
  >(null);
  const bannerTimerRef = useRef<number | null>(null);
  const highlightTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (bannerTimerRef.current !== null) {
        window.clearTimeout(bannerTimerRef.current);
      }
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>(
    DEFAULT_SURVEY_RESPONSE_COLUMN_VISIBILITY
  );
  const [selectedTicketStatuses, setSelectedTicketStatuses] = useState<string[]>(
    []
  );

  const listAbortRef = useRef<AbortController | null>(null);
  const detailAbortRef = useRef<AbortController | null>(null);

  // Load master dropdowns (Survey names & Ticket statuses)
  useEffect(() => {
    const controller = new AbortController();

    const loadMasters = async () => {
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

        const surveys = (master.PatientDepartment ?? [])
          .filter((item) => item.Id && item.Id !== "0" && item.Value)
          .map((item) => ({
            value: item.Id.trim(),
            label: item.Value.trim(),
          }));
        setSurveyOptions(surveys);

        const locations = (master.QRLocation ?? [])
          .filter((item) => item.Id && item.Id !== "0" && item.Value)
          .map((item) => ({
            value: item.Id.trim(),
            label: item.Value.trim(),
          }));
        setQrLocationOptions(locations);

        const statuses = (master.PatientStatus ?? [])
          .filter((item) => item.Id && item.Id !== "0" && item.Value)
          .map((item) => ({
            value: item.Id.trim(),
            label: item.Value.trim(),
          }));
        setTicketStatusOptions(statuses);
      } catch (error) {
        if (isCancel(error) || controller.signal.aborted) return;
        console.error("Failed to load survey response master dropdowns:", error);
      }
    };

    void loadMasters();
    return () => controller.abort();
  }, [tenantId]);

  const handleTicketStatusChange = useCallback((nextStatuses: string[]) => {
    setSelectedTicketStatuses(nextStatuses);
    setCurrentPage(1);
  }, []);

  const resetPage = useCallback(() => setCurrentPage(1), []);
  const debouncedSearch = useDebouncedSearch(search, resetPage, 300);

  const loadSurveyResponses = useCallback(async () => {
    listAbortRef.current?.abort();
    const controller = new AbortController();
    listAbortRef.current = controller;

    setIsLoading(true);
    setErrorMessage(null);

    const parsedTicketId = Number(appliedFilters.ticketNo.trim());
    const parsedUhid = Number(appliedFilters.uhidNo.trim());
    const reviewStatus =
      appliedFilters.status === "New"
        ? false
        : appliedFilters.status === "Opened"
          ? true
          : undefined;
    const includeQrLocations = appliedFilters.surveyIds.includes(QR_SURVEY_ID);

    try {
      const apiRows = await fetchSurveyResponseList(
        {
          tenantId,
          searchText: debouncedSearch.trim() || undefined,
          patientTicketID:
            appliedFilters.ticketNo.trim() &&
            Number.isFinite(parsedTicketId) &&
            parsedTicketId > 0
              ? parsedTicketId
              : undefined,
          uhid:
            appliedFilters.uhidNo.trim() && Number.isFinite(parsedUhid)
              ? parsedUhid
              : undefined,
          billNo: appliedFilters.billNo.trim() || undefined,
          patientName: appliedFilters.patientName.trim() || undefined,
          surveyId:
            appliedFilters.surveyIds.length > 0
              ? appliedFilters.surveyIds.join(",")
              : undefined,
          locId:
            includeQrLocations && appliedFilters.locIds.length > 0
              ? appliedFilters.locIds.join(",")
              : undefined,
          surveyStatus:
            appliedFilters.surveyStatuses.length > 0
              ? appliedFilters.surveyStatuses.join(",")
              : undefined,
          reviewStatus,
          statusId:
            selectedTicketStatuses.length > 0
              ? selectedTicketStatuses.join(",")
              : undefined,
          startDate:
            formatIsoToApiDDMMYYYY(appliedFilters.startDate) || undefined,
          endDate:
            formatIsoToApiDDMMYYYY(appliedFilters.endDate) || undefined,
          pageNo: currentPage,
          recordCount: pageSize,
        },
        controller.signal
      );

      if (controller.signal.aborted) return;

      const mapped = apiRows.map((row, idx) =>
        mapSurveyResponseApiRecord(row, idx, currentPage, pageSize)
      );
      const total = extractApiTotalCount(apiRows, mapped.length);

      setRecords(mapped);
      setTotalRecords(total);
    } catch (error) {
      if (isCancel(error) || controller.signal.aborted) return;
      const msg =
        error instanceof Error && error.message.trim()
          ? error.message
          : "Unable to load survey responses.";
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      if (!controller.signal.aborted) {
        setIsLoading(false);
      }
    }
  }, [
    tenantId,
    debouncedSearch,
    appliedFilters,
    selectedTicketStatuses,
    currentPage,
    pageSize,
  ]);

  useEffect(() => {
    void loadSurveyResponses();
    return () => {
      listAbortRef.current?.abort();
    };
  }, [loadSurveyResponses]);

  const activeFilterCount =
    (appliedFilters.ticketNo.trim() ? 1 : 0) +
    (appliedFilters.uhidNo.trim() ? 1 : 0) +
    (appliedFilters.billNo.trim() ? 1 : 0) +
    (appliedFilters.patientName.trim() ? 1 : 0) +
    (appliedFilters.surveyIds.length > 0 ? 1 : 0) +
    (appliedFilters.surveyIds.includes(QR_SURVEY_ID) &&
    appliedFilters.locIds.length > 0
      ? 1
      : 0) +
    (appliedFilters.surveyStatuses.length > 0 ? 1 : 0) +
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
    const validationError = validateDateRangeOrder(
      draftFilters.startDate,
      draftFilters.endDate
    );
    if (validationError) {
      setDateError(validationError);
      toast.error(validationError);
      return;
    }

    const showQrLoc = draftFilters.surveyIds.includes(QR_SURVEY_ID);
    setAppliedFilters({
      ticketNo: draftFilters.ticketNo.replace(/\D/g, ""),
      uhidNo: draftFilters.uhidNo.replace(/\D/g, ""),
      billNo: draftFilters.billNo.trim(),
      patientName: draftFilters.patientName.trim(),
      surveyIds: draftFilters.surveyIds,
      locIds: showQrLoc ? draftFilters.locIds : [],
      surveyStatuses: draftFilters.surveyStatuses,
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
    const defaultFilters = createDefaultSurveyResponseFilters(2);
    setDraftFilters(defaultFilters);
    setAppliedFilters(defaultFilters);
    setDateError("");
    setCurrentPage(1);
    toast.info("Filters reset to default values.");
  };

  const loadQuestionsForRecord = useCallback(
    async (record: SurveyResponseRecord) => {
      const surveyIdForFetch = record.patientSurveyId;
      if (!surveyIdForFetch || surveyIdForFetch <= 0) {
        setDetailQuestions([]);
        setIsLoadingQuestions(false);
        setQuestionsError(null);
        return;
      }

      detailAbortRef.current?.abort();
      const controller = new AbortController();
      detailAbortRef.current = controller;

      setIsLoadingQuestions(true);
      setQuestionsError(null);

      try {
        const dtos = await fetchSurveyResponseData(
          surveyIdForFetch,
          controller.signal
        );
        if (controller.signal.aborted) return;
        setDetailQuestions(mapSurveyQuestionDtos(dtos));
      } catch (error) {
        if (isCancel(error) || controller.signal.aborted) return;
        const msg =
          error instanceof Error && error.message.trim()
            ? error.message
            : "Failed to load survey response questions.";
        setQuestionsError(msg);
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingQuestions(false);
        }
      }
    },
    []
  );

  const handleOpenResponse = useCallback(
    (record: SurveyResponseRecord) => {
      setActiveViewTab("patient-details");
      setSelectedResponse(record);
      setDetailQuestions(undefined);
      setIsDetailOpen(true);
      void loadQuestionsForRecord(record);

      // Automatically mark 'New' record as 'Opened' (recordType = 1)
      if (record.status === "New" && record.patientSurveyId) {
        const targetPatientSurveyId = record.patientSurveyId;
        void updateSurveyResponseView(
          targetPatientSurveyId,
          1,
          authUserId ?? undefined
        )
          .then(() => {
            setRecords((prev) =>
              prev.map((item) =>
                item.patientSurveyId === targetPatientSurveyId
                  ? { ...item, status: "Opened" }
                  : item
              )
            );
            setSelectedResponse((prev) =>
              prev && prev.patientSurveyId === targetPatientSurveyId
                ? { ...prev, status: "Opened" }
                : prev
            );
          })
          .catch((error) => {
            console.warn("Failed to mark survey response as Opened:", error);
          });
      }
    },
    [authUserId, loadQuestionsForRecord]
  );

  const closeResponsePanel = useCallback(() => {
    detailAbortRef.current?.abort();
    setIsCreateTicketOpen(false);
    setIsDetailOpen(false);
    setSelectedResponse(null);
    setDetailQuestions(undefined);
    setQuestionsError(null);
  }, []);

  const handleMarkAsNew = async () => {
    if (
      !selectedResponse ||
      !selectedResponse.patientSurveyId ||
      markingSNoRef.current !== null
    ) {
      return;
    }
    if (!isSurveyResponseOpen(selectedResponse.status)) return;

    const targetRecord = selectedResponse;
    markingSNoRef.current = targetRecord.sNo;
    setMarkingAsNewSNo(targetRecord.sNo);

    try {
      await updateSurveyResponseView(
        targetRecord.patientSurveyId!,
        2,
        authUserId ?? undefined
      );

      setRecords((prev) =>
        prev.map((item) =>
          item.patientSurveyId === targetRecord.patientSurveyId
            ? { ...item, status: "New" }
            : item
        )
      );
      setSelectedResponse((prev) =>
        prev && prev.patientSurveyId === targetRecord.patientSurveyId
          ? { ...prev, status: "New" }
          : prev
      );
      toast.success(
        `Status updated to New for ${
          targetRecord.patientName !== "-"
            ? targetRecord.patientName
            : `ID ${targetRecord.patientSurveyId}`
        }.`
      );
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

  const hasCreatedTicket = useMemo(() => {
    if (!selectedResponse) return false;
    return Boolean(
      (selectedResponse.patientTicketId != null &&
        selectedResponse.patientTicketId > 0) ||
        (selectedResponse.ticketStatus &&
          selectedResponse.ticketStatus !== "Create Ticket")
    );
  }, [selectedResponse]);

  const isTicketCreationDisallowed =
    selectedResponse?.isTicketCreation === false;

  const isSurveyNotStarted =
    !selectedResponse?.surveyStatus ||
    selectedResponse.surveyStatus === "-" ||
    selectedResponse.surveyStatus.toUpperCase() === "STARTED";

  const handleCreateTicket = () => {
    if (!selectedResponse) return;
    if (hasCreatedTicket) return;
    if (isTicketCreationDisallowed) {
      toast.warning(
        "Ticket creation is not allowed in the survey configuration."
      );
      return;
    }
    if (isSurveyNotStarted) {
      toast.warning("Patient has not completed enough of the survey yet.");
      return;
    }
    setIsCreateTicketOpen(true);
  };

  const handleMarkNotApplicable = async () => {
    if (!selectedResponse || !selectedResponse.patientSurveyId || isMarkingNA) {
      return;
    }

    setIsMarkingNA(true);
    try {
      await updateSurveyResponseView(
        selectedResponse.patientSurveyId,
        3,
        authUserId ?? undefined
      );
      toast.info(
        `${
          selectedResponse.patientName !== "-"
            ? selectedResponse.patientName
            : `Record ${selectedResponse.patientSurveyId}`
        } marked as Not Applicable.`
      );
      closeResponsePanel();
      void loadSurveyResponses();
    } catch (error) {
      const message =
        error instanceof Error && error.message
          ? error.message
          : "Failed to mark survey response as Not Applicable.";
      toast.error(message);
    } finally {
      setIsMarkingNA(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const handleExport = async () => {
    if (isExporting) return;

    if (!appliedFilters.startDate || !appliedFilters.endDate) {
      toast.warning("Please select both start and end dates.");
      return;
    }

    const startDateObj = parse(
      appliedFilters.startDate,
      "yyyy-MM-dd",
      new Date(2000, 0, 1)
    );
    const endDateObj = parse(
      appliedFilters.endDate,
      "yyyy-MM-dd",
      new Date(2000, 0, 1)
    );
    if (!isValid(startDateObj) || !isValid(endDateObj)) {
      toast.warning("Please select a valid date range.");
      return;
    }

    if (endDateObj > addMonths(startDateObj, 1)) {
      toast.warning("Start and end date should not exceed one month.");
      return;
    }

    const targetSurveys =
      appliedFilters.surveyIds.length > 0
        ? appliedFilters.surveyIds.map((id) => ({
            value: id,
            label:
              surveyOptions.find((opt) => opt.value === id)?.label ??
              `Survey ${id}`,
          }))
        : surveyOptions;

    const validSurveys = targetSurveys.filter((item) => {
      const numericId = Number(item.value);
      return Number.isFinite(numericId) && numericId > 0;
    });

    if (validSurveys.length === 0) {
      toast.info("No surveys available to export.");
      return;
    }

    const apiStartDate = formatIsoToApiDDMMYYYY(appliedFilters.startDate);
    const apiEndDate = formatIsoToApiDDMMYYYY(appliedFilters.endDate);

    setIsExporting(true);
    const toastId = toast.loading("Preparing Excel export...");

    try {
      const results = await Promise.all(
        validSurveys.map(async (survey) => {
          const rows = await exportSurveyResponse({
            surveyId: Number(survey.value),
            startDate: apiStartDate,
            endDate: apiEndDate,
          });
          return { survey, rows };
        })
      );

      const sheets = results
        .filter((entry) => entry.rows.length > 0)
        .map((entry) => {
          const firstRow = entry.rows[0];
          const sheetTitle = String(
            firstRow?.SurveyShortName ||
              firstRow?.SurveyName ||
              entry.survey.label ||
              `Survey_${entry.survey.value}`
          ).trim();
          return {
            name: sheetTitle,
            rows: entry.rows,
          };
        });

      if (sheets.length === 0) {
        toast.info("No data available to export for the selected dates.", {
          id: toastId,
        });
        return;
      }

      const fileName = `SurveyResponse_${format(new Date(), "ddMMyyyyHHmm")}.xlsx`;
      exportWorkbookXlsx(sheets, fileName);
      toast.success("Survey responses exported to Excel successfully.", {
        id: toastId,
      });
    } catch (error) {
      const msg =
        error instanceof Error && error.message.trim()
          ? error.message
          : "Unable to export survey responses.";
      toast.error(msg, { id: toastId });
    } finally {
      setIsExporting(false);
    }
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
          const a = parseDayTimestamp(rowA.original.startTime) ?? 0;
          const b = parseDayTimestamp(rowB.original.startTime) ?? 0;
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
            {row.original.uhidNo || "-"}
          </span>
        ),
      },
      {
        accessorKey: "globalUhidNo",
        header: "Global UHID No",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-700">
            {row.original.globalUhidNo || "-"}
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
            {row.original.billNo || "-"}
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

  const showQrLocationFilter = draftFilters.surveyIds.includes(QR_SURVEY_ID);

  const surveyCompletionOptions = useMemo<MultiSelectOption[]>(
    () =>
      SURVEY_COMPLETION_FILTER_OPTIONS.map((opt) => ({
        value: opt.value,
        label: opt.label,
      })),
    []
  );

  const filterPanelContent = (
    <FilterGrid className="text-xs">
      <div>
        <label
          htmlFor="sr-filter-ticket"
          className="block text-xs font-semibold text-slate-700 mb-1.5"
        >
          Ticket No
        </label>
        <input
          id="sr-filter-ticket"
          type="text"
          inputMode="numeric"
          value={draftFilters.ticketNo}
          onChange={(e) =>
            setDraftFilters((prev) => ({
              ...prev,
              ticketNo: e.target.value.replace(/\D/g, ""),
            }))
          }
          placeholder="Enter Ticket No"
          className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-700 placeholder:text-slate-400 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 transition"
        />
      </div>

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
          inputMode="numeric"
          value={draftFilters.uhidNo}
          onChange={(e) =>
            setDraftFilters((prev) => ({
              ...prev,
              uhidNo: e.target.value.replace(/\D/g, ""),
            }))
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
        <MultiSelect
          id="sr-filter-survey"
          options={surveyOptions}
          value={draftFilters.surveyIds}
          onChange={(nextIds) =>
            setDraftFilters((prev) => ({
              ...prev,
              surveyIds: nextIds,
              locIds: nextIds.includes(QR_SURVEY_ID) ? prev.locIds : [],
            }))
          }
          placeholder="Please Select"
          searchPlaceholder="Search surveys"
          searchAriaLabel="Search surveys"
          selectAllLabel="Select all"
          emptyMessage="No surveys found."
          maxVisibleBadges={1}
          className="min-h-[34px] border-slate-300 hover:border-slate-400 text-xs"
        />
      </div>

      {showQrLocationFilter && (
        <div>
          <label
            htmlFor="sr-filter-qr-location"
            className="block text-xs font-semibold text-slate-700 mb-1.5"
          >
            QR Location
          </label>
          <MultiSelect
            id="sr-filter-qr-location"
            options={qrLocationOptions}
            value={draftFilters.locIds}
            onChange={(nextLocs) =>
              setDraftFilters((prev) => ({ ...prev, locIds: nextLocs }))
            }
            placeholder="Please Select"
            searchPlaceholder="Search locations"
            searchAriaLabel="Search QR locations"
            selectAllLabel="Select all"
            emptyMessage="No QR locations found."
            maxVisibleBadges={1}
            className="min-h-[34px] border-slate-300 hover:border-slate-400 text-xs"
          />
        </div>
      )}

      <div>
        <label
          htmlFor="sr-filter-survey-status"
          className="block text-xs font-semibold text-slate-700 mb-1.5"
        >
          Survey Status
        </label>
        <MultiSelect
          id="sr-filter-survey-status"
          options={surveyCompletionOptions}
          value={draftFilters.surveyStatuses}
          onChange={(nextStatuses) =>
            setDraftFilters((prev) => ({
              ...prev,
              surveyStatuses: nextStatuses,
            }))
          }
          placeholder="Please Select"
          searchPlaceholder="Search status"
          searchAriaLabel="Search survey statuses"
          selectAllLabel="Select all"
          emptyMessage="No statuses found."
          maxVisibleBadges={1}
          className="min-h-[34px] border-slate-300 hover:border-slate-400 text-xs"
        />
      </div>

      <div>
        <label
          htmlFor="sr-filter-status"
          className="block text-xs font-semibold text-slate-700 mb-1.5"
        >
          Review Status
        </label>
        <select
          id="sr-filter-status"
          className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-700 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 transition"
          value={draftFilters.status}
          onChange={(e) =>
            setDraftFilters((prev) => ({
              ...prev,
              status: e.target.value as "" | "New" | "Opened",
            }))
          }
        >
          <option value="">Select</option>
          {SURVEY_REVIEW_STATUS_OPTIONS.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </div>

      <div>
        <span className="block text-xs font-semibold text-slate-700 mb-1.5">
          Response Start Date
        </span>
        <DatePicker
          id="sr-filter-start-date"
          value={draftFilters.startDate}
          onChange={(val) => {
            setDraftFilters((prev) => ({ ...prev, startDate: val }));
            setDateError(
              validateDateRangeOrder(val, draftFilters.endDate)
            );
          }}
          placeholder="Select start date"
          allowClear
          maxDate={draftFilters.endDate || undefined}
        />
      </div>

      <div>
        <span className="block text-xs font-semibold text-slate-700 mb-1.5">
          Response End Date
        </span>
        <DatePicker
          id="sr-filter-end-date"
          value={draftFilters.endDate}
          onChange={(val) => {
            setDraftFilters((prev) => ({ ...prev, endDate: val }));
            setDateError(
              validateDateRangeOrder(draftFilters.startDate, val)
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
        {/* Top Header */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col 2xl:flex-row 2xl:items-center 2xl:justify-between gap-4">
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
            defaultColumnVisibility={DEFAULT_SURVEY_RESPONSE_COLUMN_VISIBILITY}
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
            onExport={() => void handleExport()}
            exportTitle={
              isExporting
                ? "Exporting Survey Responses..."
                : "Export Survey Responses Excel"
            }
            onPrint={() => window.print()}
            showFilterAction={true}
          />
        </div>

        {ticketSuccessBanner && (
          <div
            role="status"
            aria-live="polite"
            className="mx-4 sm:mx-5 mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800 flex items-center justify-between gap-3"
          >
            <span className="flex items-center gap-2 font-medium">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>{ticketSuccessBanner}</span>
            </span>
            <button
              type="button"
              onClick={() => setTicketSuccessBanner(null)}
              aria-label="Dismiss success message"
              className="inline-flex items-center justify-center rounded-md p-1 text-emerald-700 hover:bg-emerald-100 cursor-pointer transition shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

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
              onClick={() => void loadSurveyResponses()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer transition shrink-0"
            >
              <RefreshCw className="h-3 w-3" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {/* DataTable */}
        <div className="relative">
          <DataTable
            columns={columns}
            data={records}
            isLoading={isLoading}
            columnVisibility={columnVisibility}
            onColumnVisibilityChange={setColumnVisibility}
            stickyColumns={false}
            emptyMessage={
              isLoading
                ? "Loading survey responses..."
                : debouncedSearch ||
                    hasActiveFilters ||
                    selectedTicketStatuses.length > 0
                  ? "No survey responses match your search or filter criteria."
                  : "No survey response records found."
            }
            tableClassName="tbl"
            headerClassName="bg-[#0B132B]"
            headCellClassName="text-xs font-semibold text-white tracking-normal py-3.5 px-4"
            cellClassName="py-3.5 px-4 text-xs border-b border-slate-100"
            rowClassName={(row) =>
              highlightedPatientSurveyId !== null &&
              row.patientSurveyId === highlightedPatientSurveyId
                ? "bg-emerald-50/90 hover:bg-emerald-50 transition-colors duration-500"
                : "hover:bg-slate-50/80 transition"
            }
          />
        </div>

        {/* Pagination */}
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

      {/* View Response CustomPanel */}
      <CustomPanel
        isOpen={isDetailOpen}
        onClose={closeResponsePanel}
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
              {!hasCreatedTicket && (
                <button
                  type="button"
                  onClick={handleCreateTicket}
                  disabled={isTicketCreationDisallowed}
                  title={
                    isTicketCreationDisallowed
                      ? "Ticket creation is not allowed in the survey configuration."
                      : undefined
                  }
                  className="px-3.5 py-1.5 rounded-lg bg-[#08805e] hover:bg-[#066a4e] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer whitespace-nowrap"
                >
                  Create Ticket
                </button>
              )}
              {hasCreatedTicket &&
                selectedResponse.patientTicketId != null &&
                selectedResponse.patientTicketId > 0 && (
                  <Badge variant="info" className="font-mono shrink-0">
                    Ticket No - {selectedResponse.patientTicketId}
                  </Badge>
                )}
            </div>
          ) : null
        }
        footer={
          <div className="flex items-center justify-end gap-2.5">
            {selectedResponse &&
              !hasCreatedTicket &&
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
                onClick={() => void handleMarkNotApplicable()}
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
          isEmpty={!selectedResponse}
          emptyMessage="No survey response details found for the selected record."
        >
          {selectedResponse && (
            <SurveyResponseDetailTabs
              record={selectedResponse}
              activeTab={activeViewTab}
              onTabChange={setActiveViewTab}
              questions={detailQuestions}
              isLoadingQuestions={isLoadingQuestions}
              questionsError={questionsError}
              onRetryQuestions={() => {
                if (selectedResponse) {
                  void loadQuestionsForRecord(selectedResponse);
                }
              }}
            />
          )}
        </RecordDetailPanelContent>
      </CustomPanel>

      {/* Create Ticket CustomPanel */}
      <CreateTicketPanel
        isOpen={isCreateTicketOpen}
        onClose={() => setIsCreateTicketOpen(false)}
        surveyResponse={selectedResponse}
        onSubmitted={(payload) => {
          const targetPatientSurveyId =
            selectedResponse?.patientSurveyId ?? null;
          const targetPatientName =
            payload.patientName && payload.patientName !== "-"
              ? payload.patientName
              : selectedResponse?.patientName &&
                  selectedResponse.patientName !== "-"
                ? selectedResponse.patientName
                : payload.uhid || "survey response";
          const ticketLabel =
            payload.createdTicketIds.length === 1
              ? `Ticket #${payload.createdTicketIds[0]}`
              : payload.createdTicketIds.length > 1
                ? `${payload.categories.length} tickets (${payload.createdTicketIds.map((id) => `#${id}`).join(", ")})`
                : `${payload.categories.length} ticket${payload.categories.length > 1 ? "s" : ""}`;

          setTicketSuccessBanner(
            `${ticketLabel} created successfully for ${targetPatientName}.`
          );
          if (bannerTimerRef.current !== null) {
            window.clearTimeout(bannerTimerRef.current);
          }
          bannerTimerRef.current = window.setTimeout(() => {
            setTicketSuccessBanner(null);
            bannerTimerRef.current = null;
          }, 6000);

          setHighlightedPatientSurveyId(targetPatientSurveyId);
          if (highlightTimerRef.current !== null) {
            window.clearTimeout(highlightTimerRef.current);
          }
          highlightTimerRef.current = window.setTimeout(() => {
            setHighlightedPatientSurveyId(null);
            highlightTimerRef.current = null;
          }, 4000);

          closeResponsePanel();
          void loadSurveyResponses();
        }}
      />
    </>
  );
};

export default SurveyResponseTable;
