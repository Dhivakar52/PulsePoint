import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ColumnDef, VisibilityState } from "@tanstack/react-table";
import type { DateRange } from "react-day-picker";
import { format, subDays, subMonths } from "date-fns";
import {
  AlertCircle,
  BarChart3,
  Calendar as CalendarIcon,
  CheckCircle2,
  Clock3,
  Gauge,
  Loader2,
  Percent,
  RefreshCw,
  Search,
  Ticket as TicketIcon,
} from "lucide-react";
import { isCancel } from "axios";
import { toast } from "sonner";
import { ShowHideColumns } from "@/common/Column";
import { DataTable } from "@/common/Datatable";
import { FilterGrid } from "@/common/FilterGrid";
import { Badge } from "@/components/ui/badge";
import { Calendar } from "@/components/ui/calendar";
import {
  ChartContainer,
  ChartLegendContent,
  ShadcnBarChart,
  ShadcnDonutChart,
  type BarChartDatum,
  type BarChartSeries,
  type ChartConfig,
  type DonutChartDatum,
} from "@/components/ui/chart";
import { MultiSelect, type MultiSelectOption } from "@/components/ui/multi-select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  EMPTY_DASHBOARD_METRICS,
  mapDashboardDtoToMetrics,
  SURVEY_SERIES_COLORS,
  type DashboardDateRange,
  type SurveySummaryRow,
} from "@/components/Dashboard/dashboardMetrics";
import { DEFAULT_TENANT_ID } from "@/constants/requestActionConstants";
import { PULSEPOINT_ROLE_IDS } from "@/dataTypes/roles";
import { cn } from "@/lib/utils";
import {
  fetchDashboardMaster,
  fetchPulsePointDashboard,
  fetchSurveyNames,
  type PulsePointDashboardDto,
  type PulsePointDropDownDto,
} from "@/services/servicesApi";
import { useAuthStore } from "@/store/useAuthStore";

const getInitialDateRange = (): DashboardDateRange => {
  const to = new Date();
  return {
    from: subMonths(to, 3),
    to,
  };
};

const mapSurveyDropdownOptions = (
  items: PulsePointDropDownDto[] | null | undefined
): MultiSelectOption[] =>
  (items ?? [])
    .filter(
      (item) =>
        item &&
        typeof item.Id === "string" &&
        item.Id.trim() !== "" &&
        item.Id.trim() !== "0"
    )
    .map((item) => ({
      value: item.Id.trim(),
      label: String(item.Value ?? item.Id).trim(),
    }));

const NPS_CHART_CONFIG: ChartConfig = {
  promoters: { label: "Promoters", color: "#08805e" },
  passives: { label: "Passives", color: "#f59e0b" },
  detractors: { label: "Detractors", color: "#ef4444" },
};

const TICKET_COMPARE_CONFIG: ChartConfig = {
  created: { label: "Created Tickets", color: "#047457" },
  closed: { label: "Closed Tickets", color: "#08805e" },
};

const TICKET_STATUS_CONFIG: ChartConfig = {
  closed: { label: "Closed", color: "#08805e" },
  inProgress: { label: "In Progress", color: "#047457" },
  completed: { label: "Completed", color: "#0ea5e9" },
  reAssigned: { label: "ReAssigned", color: "#8b5cf6" },
  reOpened: { label: "ReOpened", color: "#f59e0b" },
  delayed: { label: "Delayed", color: "#ef4444" },
  open: { label: "Completed / Reopened", color: "#f59e0b" },
};

export const DashboardView: React.FC = () => {
  const storeTenantId = useAuthStore((state) => state.tenantId);
  const roleId = useAuthStore((state) => state.roleId);
  const isGroupAdmin = roleId === PULSEPOINT_ROLE_IDS.GROUP_ADMIN;
  const defaultTenantId =
    storeTenantId != null && Number.isInteger(storeTenantId) && storeTenantId > 0
      ? storeTenantId
      : DEFAULT_TENANT_ID;

  const [tenantOptions, setTenantOptions] = useState<
    { id: string; name: string }[]
  >([]);
  const [draftTenantId, setDraftTenantId] = useState<number>(defaultTenantId);
  const [appliedTenantId, setAppliedTenantId] = useState<number>(defaultTenantId);
  const [isLoadingSurveys, setIsLoadingSurveys] = useState(false);

  const [draftRange, setDraftRange] = useState<DashboardDateRange>(
    getInitialDateRange
  );
  const [appliedRange, setAppliedRange] = useState<DashboardDateRange>(
    getInitialDateRange
  );

  const [surveyOptions, setSurveyOptions] = useState<MultiSelectOption[]>([]);
  const [draftSurveys, setDraftSurveys] = useState<string[]>([]);
  const [appliedSurveys, setAppliedSurveys] = useState<string[]>([]);

  const [dashboardDto, setDashboardDto] =
    useState<PulsePointDashboardDto | null>(null);
  const [isLoadingMaster, setIsLoadingMaster] = useState(true);
  const [isLoadingDashboard, setIsLoadingDashboard] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [isDateOpen, setIsDateOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("summary");
  const [summaryColumnVisibility, setSummaryColumnVisibility] =
    useState<VisibilityState>({});

  const dashboardAbortRef = useRef<AbortController | null>(null);
  const surveyAbortRef = useRef<AbortController | null>(null);

  const loadDashboardData = useCallback(
    async (
      range: DashboardDateRange,
      selectedSurveyIds: string[],
      allOptionIds: string[],
      targetTenantId: number
    ) => {
      if (allOptionIds.length > 0 && selectedSurveyIds.length === 0) {
        dashboardAbortRef.current?.abort();
        setDashboardDto(null);
        setErrorMessage(null);
        setIsLoadingDashboard(false);
        return;
      }

      dashboardAbortRef.current?.abort();
      const controller = new AbortController();
      dashboardAbortRef.current = controller;

      setIsLoadingDashboard(true);
      setErrorMessage(null);

      // MVC Dashboard sends all selected survey IDs comma-joined (`$("#SurveyID").val().join(',')`)
      const effectiveIds =
        selectedSurveyIds.length > 0 ? selectedSurveyIds : allOptionIds;
      const surveyIdParam = effectiveIds.join(",");

      try {
        const data = await fetchPulsePointDashboard(
          {
            tenantId: targetTenantId,
            startDate: format(range.from, "yyyy-MM-dd"),
            endDate: format(range.to, "yyyy-MM-dd"),
            surveyId: surveyIdParam,
          },
          controller.signal
        );

        if (controller.signal.aborted) return;
        setDashboardDto(data);
      } catch (error) {
        if (isCancel(error) || controller.signal.aborted) return;
        const msg =
          error instanceof Error && error.message.trim()
            ? error.message
            : "Unable to load dashboard analytics.";
        setErrorMessage(msg);
        toast.error(msg);
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingDashboard(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    const controller = new AbortController();
    setIsLoadingMaster(true);
    setDraftTenantId(defaultTenantId);
    setAppliedTenantId(defaultTenantId);

    const initDashboard = async () => {
      let optionIds: string[] = [];
      let resolvedTenantId = defaultTenantId;
      try {
        const master = await fetchDashboardMaster(
          defaultTenantId,
          controller.signal
        );
        if (controller.signal.aborted) return;

        const tenants = (master?.LoadTenant ?? [])
          .filter(
            (item) =>
              item &&
              typeof item.Id === "string" &&
              item.Id.trim() !== "" &&
              item.Id.trim() !== "0"
          )
          .map((item) => ({
            id: item.Id.trim(),
            name: String(item.Value ?? item.Id).trim(),
          }));
        setTenantOptions(tenants);

        if (
          tenants.length > 0 &&
          !tenants.some((t) => Number(t.id) === resolvedTenantId)
        ) {
          const firstTenant = Number(tenants[0].id);
          if (Number.isInteger(firstTenant) && firstTenant > 0) {
            resolvedTenantId = firstTenant;
            setDraftTenantId(firstTenant);
            setAppliedTenantId(firstTenant);
          }
        }

        const options = mapSurveyDropdownOptions(master?.PatientDepartment);
        optionIds = options.map((o) => o.value);
        setSurveyOptions(options);
        setDraftSurveys(optionIds);
        setAppliedSurveys(optionIds);
      } catch (error) {
        if (isCancel(error) || controller.signal.aborted) return;
        console.error("Failed to load dashboard master:", error);
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingMaster(false);
        }
      }

      if (!controller.signal.aborted) {
        await loadDashboardData(
          appliedRange,
          optionIds,
          optionIds,
          resolvedTenantId
        );
      }
    };

    void initDashboard();

    return () => {
      controller.abort();
      surveyAbortRef.current?.abort();
      dashboardAbortRef.current?.abort();
    };
    // Run on mount or store tenant change only; subsequent searches use handleApplySearch
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultTenantId]);

  const metrics = useMemo(
    () =>
      dashboardDto ? mapDashboardDtoToMetrics(dashboardDto) : EMPTY_DASHBOARD_METRICS,
    [dashboardDto]
  );

  const allSurveyIds = useMemo(
    () => surveyOptions.map((o) => o.value),
    [surveyOptions]
  );

  const handleTenantChange = async (nextTenantStr: string) => {
    const nextTenantId = Number(nextTenantStr);
    if (!Number.isInteger(nextTenantId) || nextTenantId <= 0) return;

    setDraftTenantId(nextTenantId);
    surveyAbortRef.current?.abort();
    const controller = new AbortController();
    surveyAbortRef.current = controller;
    setIsLoadingSurveys(true);

    try {
      const rows = await fetchSurveyNames(nextTenantId, controller.signal);
      if (controller.signal.aborted) return;
      const nextOptions = mapSurveyDropdownOptions(rows);
      const nextIds = nextOptions.map((o) => o.value);
      setSurveyOptions(nextOptions);
      setDraftSurveys(nextIds);
    } catch (error) {
      if (isCancel(error) || controller.signal.aborted) return;
      console.error("Failed to fetch tenant surveys:", error);
      toast.error("Unable to load surveys for selected tenant.");
    } finally {
      if (!controller.signal.aborted) {
        setIsLoadingSurveys(false);
      }
    }
  };

  const handleApplySearch = () => {
    setAppliedRange(draftRange);
    setAppliedSurveys(draftSurveys);
    setAppliedTenantId(draftTenantId);
    if (allSurveyIds.length > 0 && draftSurveys.length === 0) {
      toast.info("Select at least one survey to view analytics.");
    }
    void loadDashboardData(
      draftRange,
      draftSurveys,
      allSurveyIds,
      draftTenantId
    );
  };

  const applyPresetRange = (days: number) => {
    const to = new Date();
    const from = subDays(to, days);
    const nextRange = { from, to };
    setDraftRange(nextRange);
    setAppliedRange(nextRange);
    setAppliedSurveys(draftSurveys);
    setAppliedTenantId(draftTenantId);
    setIsDateOpen(false);
    void loadDashboardData(
      nextRange,
      draftSurveys,
      allSurveyIds,
      draftTenantId
    );
  };

  const isLoading = isLoadingMaster || isLoadingDashboard;

  const rangeDisplayText = `${format(draftRange.from, "dd/MM/yyyy")} - ${format(
    draftRange.to,
    "dd/MM/yyyy"
  )}`;
  const appliedRangeLabel = `${format(
    appliedRange.from,
    "dd/MM/yyyy"
  )} - ${format(appliedRange.to, "dd/MM/yyyy")}`;

  // Tab 1: Survey Summary Table Columns
  const summaryColumns = useMemo<ColumnDef<SurveySummaryRow>[]>(
    () => [
      {
        accessorKey: "timePeriod",
        header: "Time Period",
        cell: ({ row }) => (
          <span className="font-semibold text-slate-800 whitespace-nowrap">
            {row.original.timePeriod}
          </span>
        ),
      },
      {
        accessorKey: "uniquePatient",
        header: "Unique Patient",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-700 tabular-nums">
            {row.original.uniquePatient}
          </span>
        ),
      },
      {
        accessorKey: "surveyCompleted",
        header: "Survey Completed",
        cell: ({ row }) => (
          <span className="font-mono text-xs font-medium text-emerald-700 tabular-nums">
            {row.original.surveyCompleted}
          </span>
        ),
      },
      {
        accessorKey: "surveyPartial",
        header: "Survey Partial",
        cell: ({ row }) => (
          <span className="font-mono text-xs font-medium text-amber-700 tabular-nums">
            {row.original.surveyPartial}
          </span>
        ),
      },
      {
        accessorKey: "totalSurveys",
        header: "Total Surveys",
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
            {row.original.totalSurveys}
          </span>
        ),
      },
      {
        accessorKey: "nps",
        header: "NPS",
        cell: ({ row }) => {
          const val = row.original.nps;
          if (val === null) {
            return <span className="text-xs text-slate-400">—</span>;
          }
          return (
            <Badge
              variant={val >= 0 ? "success" : "danger"}
              className="font-mono tabular-nums"
            >
              {val.toFixed(2)}
            </Badge>
          );
        },
      },
      {
        accessorKey: "actionCreated",
        header: "Action Created",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-700 tabular-nums">
            {row.original.actionCreated}
          </span>
        ),
      },
      {
        accessorKey: "actionClosed",
        header: "Action Closed",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-emerald-700 tabular-nums">
            {row.original.actionClosed}
          </span>
        ),
      },
      {
        accessorKey: "actionOngoing",
        header: "Action Ongoing",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-blue-700 tabular-nums">
            {row.original.actionOngoing}
          </span>
        ),
      },
      {
        accessorKey: "actionDelayed",
        header: "Action Delayed",
        cell: ({ row }) => (
          <span
            className={cn(
              "font-mono text-xs tabular-nums",
              row.original.actionDelayed > 0
                ? "font-semibold text-rose-600"
                : "text-slate-600"
            )}
          >
            {row.original.actionDelayed}
          </span>
        ),
      },
    ],
    []
  );

  // Tab 1 Charts Data
  const npsDonutData: DonutChartDatum[] = useMemo(
    () => [
      { key: "detractors", label: "Detractors", value: metrics.detractors, color: "#ef4444" },
      { key: "passives", label: "Passives", value: metrics.passives, color: "#f59e0b" },
      { key: "promoters", label: "Promoters", value: metrics.promoters, color: "#08805e" },
    ],
    [metrics.detractors, metrics.passives, metrics.promoters]
  );

  const npsBarData: BarChartDatum[] = useMemo(
    () =>
      metrics.surveyNpsList.map((item) => ({
        category: item.shortName,
        values: { nps: item.nps ?? 0 },
      })),
    [metrics.surveyNpsList]
  );

  // Tab 2 Charts Data
  const activeSurveySeries: BarChartSeries[] = useMemo(
    () =>
      metrics.monthlySurveySeries.map((survey, idx) => ({
        key: survey.key,
        label: survey.label,
        color: SURVEY_SERIES_COLORS[idx % SURVEY_SERIES_COLORS.length],
      })),
    [metrics.monthlySurveySeries]
  );

  const monthlyBarData: BarChartDatum[] = useMemo(
    () =>
      metrics.monthlyResponses.map((m) => ({
        category: m.monthLabel,
        values: m.values,
      })),
    [metrics.monthlyResponses]
  );

  const createdClosedBarData: BarChartDatum[] = useMemo(
    () =>
      metrics.surveyTicketComparison.map((row) => ({
        category: row.surveyName,
        values: {
          created: row.created,
          closed: row.closed,
        },
      })),
    [metrics.surveyTicketComparison]
  );

  // Tab 3 Charts Data
  const ticketDonutData: DonutChartDatum[] = useMemo(
    () =>
      metrics.ticketStatusBreakdown
        .filter((item) => item.key !== "delayed")
        .map((item) => ({
          key: item.key,
          label: item.label,
          value: item.count,
          color: item.color,
        })),
    [metrics.ticketStatusBreakdown]
  );

  const categoryStackedData: BarChartDatum[] = useMemo(
    () =>
      metrics.categoryTicketStatus.map((row) => ({
        category: row.category,
        values: {
          closed: row.closed,
          inProgress: row.inProgress,
          open: row.open,
        },
      })),
    [metrics.categoryTicketStatus]
  );

  return (
    <div className="p-3.5 sm:p-5 md:p-6 space-y-5">
      {/* Modern Header & Filter Bar */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0 xl:shrink-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#08805e] flex items-center justify-center shrink-0 border border-emerald-200/70 shadow-xs">
              <Gauge className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
                Dashboard
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Survey analytics, NPS breakdown, and ticket resolution overview
              </p>
            </div>
          </div>

          {/* Filter Controls: Date, optional Tenant (GroupAdmin), Survey Name + Aligned Search */}
          <div className="flex flex-col sm:flex-row sm:items-end gap-3 w-full xl:w-auto min-w-0">
            <FilterGrid
              className={cn(
                "gap-3 w-full flex-1 min-w-0",
                isGroupAdmin && tenantOptions.length > 0
                  ? "sm:grid-cols-3 xl:w-[680px] 2xl:w-[740px]"
                  : "xl:w-[500px] 2xl:w-[540px]"
              )}
            >
              {/* Date Range */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Date
              </label>
              <Popover open={isDateOpen} onOpenChange={setIsDateOpen}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    className="w-full h-[38px] px-3 flex items-center justify-between gap-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-800 hover:border-slate-400 focus:outline-none focus:ring-2 focus:ring-[#08805e]/20 focus:border-[#08805e] transition cursor-pointer"
                  >
                    <span className="flex items-center gap-2 truncate font-mono">
                      <CalendarIcon className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                      <span className="truncate">{rangeDisplayText}</span>
                    </span>
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  align="start"
                  sideOffset={6}
                  className="w-auto p-3 rounded-xl border border-slate-200 bg-white shadow-xl"
                >
                  <div className="flex flex-wrap gap-1.5 pb-2.5 mb-2 border-b border-slate-100">
                    <button
                      type="button"
                      onClick={() => applyPresetRange(6)}
                      className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer transition"
                    >
                      Last 7 Days
                    </button>
                    <button
                      type="button"
                      onClick={() => applyPresetRange(30)}
                      className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer transition"
                    >
                      Last 30 Days
                    </button>
                    <button
                      type="button"
                      onClick={() => applyPresetRange(91)}
                      className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer transition"
                    >
                      Last 90 Days
                    </button>
                  </div>
                  <Calendar
                    mode="range"
                    selected={{ from: draftRange.from, to: draftRange.to }}
                    defaultMonth={draftRange.to}
                    onSelect={(range: DateRange | undefined) => {
                      if (range?.from) {
                        setDraftRange({
                          from: range.from,
                          to: range.to ?? range.from,
                        });
                      }
                    }}
                    numberOfMonths={1}
                  />
                </PopoverContent>
              </Popover>
            </div>

            {/* Tenant Selector (GroupAdmin RoleID === 1 only, matching MVC Dashboard.cshtml) */}
            {isGroupAdmin && tenantOptions.length > 0 && (
              <div>
                <label
                  htmlFor="dashboard-tenant-select"
                  className="block text-[11px] font-semibold text-slate-600 mb-1"
                >
                  Tenant
                </label>
                <select
                  id="dashboard-tenant-select"
                  value={String(draftTenantId)}
                  disabled={isLoadingMaster || isLoadingSurveys}
                  onChange={(e) => void handleTenantChange(e.target.value)}
                  className="w-full h-[38px] px-3 text-xs rounded-lg border border-slate-300 bg-white text-slate-800 hover:border-slate-400 focus:outline-none focus:ring-2 focus:ring-[#08805e]/20 focus:border-[#08805e] transition cursor-pointer disabled:opacity-60"
                >
                  {tenantOptions.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Survey Name MultiSelect */}
            <div>
              <label
                htmlFor="dashboard-survey-select"
                className="block text-[11px] font-semibold text-slate-600 mb-1"
              >
                Survey Name
              </label>
              <MultiSelect
                id="dashboard-survey-select"
                options={surveyOptions}
                value={draftSurveys}
                onChange={setDraftSurveys}
                disabled={isLoadingMaster || isLoadingSurveys}
                placeholder={
                  isLoadingMaster || isLoadingSurveys
                    ? "Loading surveys..."
                    : "Select surveys"
                }
                searchPlaceholder="Search surveys"
                selectAllLabel="Select all"
              />
            </div>
            </FilterGrid>

            {/* Search Button */}
            <button
              type="button"
              onClick={handleApplySearch}
              disabled={isLoading || isLoadingSurveys}
              className="h-[38px] px-4 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#047457] hover:bg-[#37a589] text-white text-xs font-semibold shadow-xs transition cursor-pointer shrink-0 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Search className="h-3.5 w-3.5" />
              )}
              <span>{isLoading ? "Loading..." : "Search"}</span>
            </button>
          </div>
        </div>
      </section>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 flex items-center justify-between gap-3"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </span>
          <button
            type="button"
            onClick={() =>
              void loadDashboardData(
                appliedRange,
                appliedSurveys,
                allSurveyIds,
                appliedTenantId
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer transition shrink-0"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Shadcn Tabs */}
      <Tabs
        value={activeTab}
        onValueChange={setActiveTab}
        className={cn("w-full transition-opacity", isLoading && "opacity-70")}
      >
        <TabsList>
          <TabsTrigger value="summary">Survey Summary</TabsTrigger>
          <TabsTrigger value="response">Survey Response</TabsTrigger>
          <TabsTrigger value="tickets">Tickets</TabsTrigger>
        </TabsList>

        {/* ================= TAB 1: SURVEY SUMMARY ================= */}
        <TabsContent value="summary" className="space-y-5">
          {/* Survey Summary Table Card */}
          <section className="rounded-2xl border border-slate-200/90 bg-white shadow-xs overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Survey Summary
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Time-period breakdown of survey completions, NPS, and ticket actions
                </p>
              </div>
              <ShowHideColumns
                columns={summaryColumns}
                columnVisibility={summaryColumnVisibility}
                onColumnVisibilityChange={setSummaryColumnVisibility}
              />
            </div>

            <DataTable
              columns={summaryColumns}
              data={metrics.summaryRows}
              columnVisibility={summaryColumnVisibility}
              onColumnVisibilityChange={setSummaryColumnVisibility}
              stickyColumns={false}
              emptyMessage="No summary data for selected filters."
              headerClassName="bg-[#0B132B]"
              headCellClassName="text-xs font-semibold text-white tracking-normal py-3 px-4"
              cellClassName="py-3 px-4 text-xs border-b border-slate-100"
              rowClassName="hover:bg-slate-50/80 transition"
            />
          </section>

          {/* NPS Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Left: NPS Donut Chart + Survey Breakdown */}
            <section className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs flex flex-col justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  NPS ({appliedRangeLabel})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Promoters, Passives &amp; Detractors breakdown
                </p>
              </div>

              <ChartContainer config={NPS_CHART_CONFIG} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-4 items-center">
                  <div className="flex flex-col items-center">
                    <ShadcnDonutChart
                      data={npsDonutData}
                      size={210}
                      thickness={30}
                      centerValue={
                        metrics.overallNps !== null
                          ? metrics.overallNps.toFixed(1)
                          : "—"
                      }
                      centerLabel="Overall NPS"
                      emptyMessage="No NPS ratings in selected range"
                    />
                    <ChartLegendContent
                      items={[
                        {
                          key: "detractors",
                          label: "Detractors",
                          color: "#ef4444",
                          value: metrics.detractors,
                        },
                        {
                          key: "passives",
                          label: "Passives",
                          color: "#f59e0b",
                          value: metrics.passives,
                        },
                        {
                          key: "promoters",
                          label: "Promoters",
                          color: "#08805e",
                          value: metrics.promoters,
                        },
                      ]}
                    />
                  </div>

                  {/* Survey-wise NPS List */}
                  <div className="min-w-[200px] rounded-xl border border-slate-100 bg-slate-50/70 p-3 space-y-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-200/70 pb-1.5">
                      Survey NPS Breakdown
                    </div>
                    {metrics.surveyNpsList.length === 0 ? (
                      <p className="text-xs text-slate-400 py-2">
                        No surveys selected
                      </p>
                    ) : (
                      <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                        {metrics.surveyNpsList.map((item) => (
                          <div
                            key={item.surveyName}
                            className="flex items-center justify-between gap-3 text-xs"
                          >
                            <span
                              className="text-slate-700 font-medium truncate max-w-[140px]"
                              title={item.surveyName}
                            >
                              {item.surveyName}
                            </span>
                            {item.nps === null ? (
                              <span className="text-slate-400 font-mono">—</span>
                            ) : (
                              <span
                                className={cn(
                                  "font-mono font-semibold tabular-nums",
                                  item.nps >= 0
                                    ? "text-emerald-700"
                                    : "text-rose-600"
                                )}
                              >
                                {item.nps.toFixed(2)}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </ChartContainer>
            </section>

            {/* Right: NPS Summary As on Date (Diverging Bar Chart) */}
            <section className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs flex flex-col justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  NPS Summary As on Date
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Survey-wise NPS performance (-100 to +100)
                </p>
              </div>

              <ChartContainer config={NPS_CHART_CONFIG} className="space-y-3">
                <ShadcnBarChart
                  data={npsBarData}
                  series={[{ key: "nps", label: "NPS Score", color: "#047457" }]}
                  mode="diverging"
                  yDomain={[-100, 100]}
                  height={250}
                  colorBySign
                  positiveColor="#08805e"
                  negativeColor="#ef4444"
                  valueFormatter={(v) => v.toFixed(2)}
                  emptyMessage="No surveys selected for NPS summary"
                />
                <ChartLegendContent
                  items={[
                    { key: "pos", label: "Positive NPS", color: "#08805e" },
                    { key: "neg", label: "Negative NPS", color: "#ef4444" },
                  ]}
                />
              </ChartContainer>
            </section>
          </div>
        </TabsContent>

        {/* ================= TAB 2: SURVEY RESPONSE ================= */}
        <TabsContent value="response" className="space-y-5">
          {/* 3 Modern Shadcn KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Partially Completed
                </p>
                <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
                  {metrics.partiallyCompleted}
                </p>
                <p className="text-[11px] text-slate-400 mt-1">
                  Out of {metrics.totalResponses} total responses
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 border border-amber-200/60 flex items-center justify-center shrink-0">
                <Clock3 className="w-5 h-5" />
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Fully Completed
                </p>
                <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
                  {metrics.fullyCompleted}
                </p>
                <p className="text-[11px] text-slate-400 mt-1">
                  Verified completed submissions
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#08805e] border border-emerald-200/60 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    Completion Rate
                  </p>
                  <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
                    {metrics.completionRate.toFixed(2)} %
                  </p>
                </div>
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#047457] border border-blue-200/60 flex items-center justify-center shrink-0">
                  <Percent className="w-5 h-5" />
                </div>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#047457] transition-all duration-300"
                  style={{ width: `${Math.min(100, Math.max(0, metrics.completionRate))}%` }}
                />
              </div>
            </div>
          </div>

          {/* 2-Column Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Survey Responses By Month */}
            <section className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Survey Responses By Month
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Monthly response volume across selected surveys
                  </p>
                </div>
                <BarChart3 className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              </div>

              <ChartContainer config={{}} className="space-y-3">
                <ShadcnBarChart
                  data={monthlyBarData}
                  series={activeSurveySeries}
                  mode="grouped"
                  height={250}
                  emptyMessage="No monthly survey responses in selected range"
                />
                <ChartLegendContent
                  items={activeSurveySeries.map((s) => ({
                    key: s.key,
                    label: s.label,
                    color: s.color,
                  }))}
                />
              </ChartContainer>
            </section>

            {/* Survey - Created & Closed Tickets */}
            <section className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Survey - Created &amp; Closed Tickets
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Comparison of tickets raised vs closed per survey
                  </p>
                </div>
                <TicketIcon className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              </div>

              <ChartContainer config={TICKET_COMPARE_CONFIG} className="space-y-3">
                <ShadcnBarChart
                  data={createdClosedBarData}
                  series={[
                    { key: "created", label: "Created Tickets", color: "#047457" },
                    { key: "closed", label: "Closed Tickets", color: "#08805e" },
                  ]}
                  mode="grouped"
                  height={250}
                  emptyMessage="No ticket data available for selected surveys"
                />
                <ChartLegendContent
                  items={[
                    { key: "created", label: "Created Tickets", color: "#047457" },
                    { key: "closed", label: "Closed Tickets", color: "#08805e" },
                  ]}
                />
              </ChartContainer>
            </section>
          </div>
        </TabsContent>

        {/* ================= TAB 3: TICKETS ================= */}
        <TabsContent value="tickets" className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Ticket Status Donut Chart */}
            <section className="lg:col-span-7 rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs flex flex-col justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Ticket Status
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Distribution of tickets by current workflow stage
                </p>
              </div>

              <ChartContainer config={TICKET_STATUS_CONFIG} className="space-y-3">
                <div className="flex flex-col items-center">
                  <ShadcnDonutChart
                    data={ticketDonutData}
                    size={220}
                    thickness={32}
                    centerValue={metrics.totalTickets}
                    centerLabel="Total Tickets"
                    emptyMessage="No tickets in selected date range"
                  />
                  <ChartLegendContent
                    items={ticketDonutData.map((d) => ({
                      key: d.key,
                      label: d.label,
                      color: d.color,
                      value: d.value,
                    }))}
                  />
                </div>
              </ChartContainer>
            </section>

            {/* Ticket Status Summary Table */}
            <section className="lg:col-span-5 rounded-2xl border border-slate-200/90 bg-white shadow-xs overflow-hidden flex flex-col">
              <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100">
                <h3 className="text-sm font-semibold text-slate-900">
                  Ticket Status Summary
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Ticket counts across workflow stages
                </p>
              </div>

              <div className="flex-1 overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-[#0B132B]">
                    <tr>
                      <th className="px-4 py-3 text-xs font-semibold text-white">
                        Ticket Status
                      </th>
                      <th className="px-4 py-3 text-xs font-semibold text-white text-right">
                        No. of Tickets
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {metrics.ticketStatusBreakdown.map((item) => (
                      <tr
                        key={item.key}
                        className="hover:bg-slate-50/80 transition-colors bg-white"
                      >
                        <td className="px-4 py-3 text-xs font-medium text-slate-700">
                          <span className="inline-flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: item.color }}
                            />
                            <span>{item.label}</span>
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs font-mono font-semibold text-slate-900 text-right tabular-nums">
                          {item.count}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-50 border-t border-slate-200">
                      <td className="px-4 py-3 text-xs font-semibold text-slate-900">
                        Total Tickets
                      </td>
                      <td className="px-4 py-3 text-xs font-mono font-bold text-slate-900 text-right tabular-nums">
                        {metrics.totalTickets}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>
          </div>

          {/* Category-wise Ticket Status Stacked Bar Chart */}
          <section className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Category-wise Ticket Status
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Breakdown of Closed, In Progress, and Open tickets per category
              </p>
            </div>

            <ChartContainer config={TICKET_STATUS_CONFIG} className="space-y-3">
              <ShadcnBarChart
                data={categoryStackedData}
                series={[
                  { key: "closed", label: "Closed", color: "#08805e" },
                  { key: "inProgress", label: "In Progress", color: "#047457" },
                  { key: "open", label: "Completed / Reopened", color: "#f59e0b" },
                ]}
                mode="stacked"
                svgWidth={980}
                height={230}
                rotateLabels
                className="max-w-5xl mx-auto"
                emptyMessage="No category ticket data for selected filters"
              />
              <ChartLegendContent
                items={[
                  { key: "closed", label: "Closed", color: "#08805e" },
                  { key: "inProgress", label: "In Progress", color: "#047457" },
                  { key: "open", label: "Completed / Reopened", color: "#f59e0b" },
                ]}
              />
            </ChartContainer>
          </section>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default DashboardView;
