import React, { useMemo, useState } from "react";
import type { ColumnDef, VisibilityState } from "@tanstack/react-table";
import type { DateRange } from "react-day-picker";
import { format } from "date-fns";
import {
  BarChart3,
  Calendar as CalendarIcon,
  CheckCircle2,
  Clock3,
  Gauge,
  Percent,
  Search,
  Ticket as TicketIcon,
} from "lucide-react";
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
  computeDashboardMetrics,
  DASHBOARD_SURVEY_OPTIONS,
  SURVEY_SERIES_COLORS,
  type DashboardDateRange,
  type SurveySummaryRow,
} from "@/components/Dashboard/dashboardMetrics";
import { cn } from "@/lib/utils";

const getInitialDateRange = (): DashboardDateRange => ({
  from: new Date(2026, 8, 10), // 10-09-2026
  to: new Date(2026, 11, 10), // 10-12-2026
});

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
  open: { label: "Open", color: "#f59e0b" },
};

export const DashboardView: React.FC = () => {
  const [draftRange, setDraftRange] = useState<DashboardDateRange>(
    getInitialDateRange
  );
  const [appliedRange, setAppliedRange] = useState<DashboardDateRange>(
    getInitialDateRange
  );

  const [draftSurveys, setDraftSurveys] = useState<string[]>(
    DASHBOARD_SURVEY_OPTIONS
  );
  const [appliedSurveys, setAppliedSurveys] = useState<string[]>(
    DASHBOARD_SURVEY_OPTIONS
  );

  const [isDateOpen, setIsDateOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("summary");
  const [summaryColumnVisibility, setSummaryColumnVisibility] =
    useState<VisibilityState>({});

  const surveyOptions: MultiSelectOption[] = useMemo(
    () =>
      DASHBOARD_SURVEY_OPTIONS.map((name) => ({
        value: name,
        label: name,
      })),
    []
  );

  const metrics = useMemo(
    () => computeDashboardMetrics(appliedRange, appliedSurveys),
    [appliedRange, appliedSurveys]
  );

  const handleApplySearch = () => {
    setAppliedRange(draftRange);
    setAppliedSurveys(draftSurveys);
  };

  const applyPresetRange = (days: number) => {
    const to = new Date(2026, 11, 10);
    const from = new Date(to);
    from.setDate(to.getDate() - days);
    setDraftRange({ from, to });
    setAppliedRange({ from, to });
    setIsDateOpen(false);
  };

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
        category: item.surveyName,
        values: { nps: item.nps ?? 0 },
      })),
    [metrics.surveyNpsList]
  );

  // Tab 2 Charts Data
  const activeSurveySeries: BarChartSeries[] = useMemo(
    () =>
      DASHBOARD_SURVEY_OPTIONS.filter((s) => appliedSurveys.includes(s)).map(
        (surveyName, idx) => ({
          key: surveyName,
          label: surveyName,
          color: SURVEY_SERIES_COLORS[idx % SURVEY_SERIES_COLORS.length],
        })
      ),
    [appliedSurveys]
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

          {/* Filter Controls: 2-Column Filter Grid + Aligned Search */}
          <div className="flex flex-col sm:flex-row sm:items-end gap-3 w-full xl:w-auto min-w-0">
            <FilterGrid className="gap-3 w-full xl:w-[500px] 2xl:w-[540px] flex-1 min-w-0">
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
                placeholder="Select surveys"
                searchPlaceholder="Search surveys"
                selectAllLabel="Select all"
              />
            </div>
            </FilterGrid>

            {/* Search Button */}
            <button
              type="button"
              onClick={handleApplySearch}
              className="h-[38px] px-4 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#047457] hover:bg-[#37a589] text-white text-xs font-semibold shadow-xs transition cursor-pointer shrink-0"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Search</span>
            </button>
          </div>
        </div>
      </section>

      {/* Shadcn Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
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
                  { key: "open", label: "Open", color: "#f59e0b" },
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
                  { key: "open", label: "Open", color: "#f59e0b" },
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
