import { format } from "date-fns";
import { parseDayTimestamp } from "@/lib/utils";
import {
  SURVEY_RESPONSE_NAME_OPTIONS,
  SURVEY_RESPONSE_RECORDS,
  type SurveyResponseRecord,
} from "@/mocks/surveyResponse.mock";
import {
  TICKET_RECORDS,
  TICKET_SURVEY_OPTIONS,
  type TicketRecord,
} from "@/mocks/ticket.mock";

export const DASHBOARD_SURVEY_OPTIONS: string[] = Array.from(
  new Set([
    ...SURVEY_RESPONSE_NAME_OPTIONS,
    ...TICKET_SURVEY_OPTIONS,
    ...SURVEY_RESPONSE_RECORDS.map((r) => r.surveyName),
    ...TICKET_RECORDS.map((r) => r.surveyName),
  ])
);

export const SURVEY_SERIES_COLORS: readonly string[] = [
  "#08805e",
  "#1861ae",
  "#4f46e5",
  "#0ea5e9",
  "#f59e0b",
  "#8b5cf6",
];

export interface DashboardDateRange {
  from: Date;
  to: Date;
}

export interface SurveySummaryRow {
  id: string;
  timePeriod: string;
  uniquePatient: number;
  surveyCompleted: number;
  surveyPartial: number;
  totalSurveys: number;
  nps: number | null;
  actionCreated: number;
  actionClosed: number;
  actionOngoing: number;
  actionDelayed: number;
}

export interface SurveyNpsBreakdown {
  surveyName: string;
  nps: number | null;
  ratedCount: number;
  totalResponses: number;
  promoters: number;
  passives: number;
  detractors: number;
}

export interface MonthlySurveySeriesRow {
  monthKey: string;
  monthLabel: string;
  values: Record<string, number>;
}

export interface SurveyTicketsComparisonRow {
  surveyName: string;
  created: number;
  closed: number;
}

export interface TicketStatusSummaryRow {
  key: string;
  label: string;
  count: number;
  color: string;
}

export interface CategoryTicketStatusRow {
  category: string;
  closed: number;
  inProgress: number;
  open: number;
}

export interface DashboardMetrics {
  filteredResponses: SurveyResponseRecord[];
  filteredTickets: TicketRecord[];
  summaryRows: SurveySummaryRow[];
  promoters: number;
  passives: number;
  detractors: number;
  overallNps: number | null;
  surveyNpsList: SurveyNpsBreakdown[];
  partiallyCompleted: number;
  fullyCompleted: number;
  totalResponses: number;
  completionRate: number;
  monthlyResponses: MonthlySurveySeriesRow[];
  surveyTicketComparison: SurveyTicketsComparisonRow[];
  ticketStatusBreakdown: TicketStatusSummaryRow[];
  totalTickets: number;
  categoryTicketStatus: CategoryTicketStatusRow[];
}

const toStartOfDayTs = (d: Date): number =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

const calculateNps = (responses: readonly SurveyResponseRecord[]) => {
  let promoters = 0;
  let passives = 0;
  let detractors = 0;

  responses.forEach((r) => {
    const score = Number(r.npsRating);
    if (!Number.isFinite(score) || r.npsRating.trim() === "" || r.npsRating.trim() === "-") {
      return;
    }
    if (score >= 9) promoters += 1;
    else if (score >= 7) passives += 1;
    else detractors += 1;
  });

  const rated = promoters + passives + detractors;
  const nps =
    rated > 0
      ? Number((((promoters - detractors) / rated) * 100).toFixed(2))
      : null;

  return { promoters, passives, detractors, rated, nps };
};

const buildSummaryRow = (
  id: string,
  timePeriod: string,
  responses: readonly SurveyResponseRecord[],
  tickets: readonly TicketRecord[],
  todayTs: number
): SurveySummaryRow => {
  const uniquePatients = new Set(
    responses.map((r) => r.uhidNo.trim()).filter(Boolean)
  ).size;
  const surveyCompleted = responses.filter(
    (r) => r.surveyStatus === "FULLY-COMPLETED"
  ).length;
  const surveyPartial = responses.filter(
    (r) => r.surveyStatus === "PARTIALLY - COMPLETED"
  ).length;
  const { nps } = calculateNps(responses);

  const actionCreated = tickets.length;
  const actionClosed = tickets.filter((t) => t.status === "Closed").length;
  const actionOngoing = tickets.filter(
    (t) => t.status === "In Progress" || t.status === "Open"
  ).length;
  const actionDelayed = tickets.filter((t) => {
    if (t.status === "Closed") return false;
    const deadlineTs = parseDayTimestamp(t.deadLine);
    return deadlineTs !== null && deadlineTs < todayTs;
  }).length;

  return {
    id,
    timePeriod,
    uniquePatient: uniquePatients,
    surveyCompleted,
    surveyPartial,
    totalSurveys: responses.length,
    nps,
    actionCreated,
    actionClosed,
    actionOngoing,
    actionDelayed,
  };
};

export function computeDashboardMetrics(
  dateRange: DashboardDateRange,
  selectedSurveys: string[]
): DashboardMetrics {
  const surveySet = new Set(selectedSurveys);
  const fromTs = toStartOfDayTs(dateRange.from);
  const toTs = toStartOfDayTs(dateRange.to);

  const now = new Date();
  const todayTs = toStartOfDayTs(now);
  const yesterdayTs = todayTs - 86_400_000;
  const last7StartTs = todayTs - 6 * 86_400_000;
  const lastMonthStartTs = todayTs - 30 * 86_400_000;

  const surveyFilteredResponses = SURVEY_RESPONSE_RECORDS.filter((r) =>
    surveySet.has(r.surveyName)
  );
  const surveyFilteredTickets = TICKET_RECORDS.filter((t) =>
    surveySet.has(t.surveyName)
  );

  const inRange = (ts: number | null, start: number, end: number) =>
    ts !== null && ts >= start && ts <= end;

  const filteredResponses = surveyFilteredResponses.filter((r) =>
    inRange(parseDayTimestamp(r.startTime), fromTs, toTs)
  );
  const filteredTickets = surveyFilteredTickets.filter((t) =>
    inRange(parseDayTimestamp(t.raisedOn), fromTs, toTs)
  );

  const rangeLabel = `${format(dateRange.from, "dd/MM/yyyy")} - ${format(
    dateRange.to,
    "dd/MM/yyyy"
  )}`;

  const summaryRows: SurveySummaryRow[] = [
    buildSummaryRow("range", rangeLabel, filteredResponses, filteredTickets, todayTs),
    buildSummaryRow(
      "today",
      "Today",
      surveyFilteredResponses.filter((r) =>
        inRange(parseDayTimestamp(r.startTime), todayTs, todayTs)
      ),
      surveyFilteredTickets.filter((t) =>
        inRange(parseDayTimestamp(t.raisedOn), todayTs, todayTs)
      ),
      todayTs
    ),
    buildSummaryRow(
      "yesterday",
      "Yesterday",
      surveyFilteredResponses.filter((r) =>
        inRange(parseDayTimestamp(r.startTime), yesterdayTs, yesterdayTs)
      ),
      surveyFilteredTickets.filter((t) =>
        inRange(parseDayTimestamp(t.raisedOn), yesterdayTs, yesterdayTs)
      ),
      todayTs
    ),
    buildSummaryRow(
      "last-7-days",
      "Last 7 Days",
      surveyFilteredResponses.filter((r) =>
        inRange(parseDayTimestamp(r.startTime), last7StartTs, todayTs)
      ),
      surveyFilteredTickets.filter((t) =>
        inRange(parseDayTimestamp(t.raisedOn), last7StartTs, todayTs)
      ),
      todayTs
    ),
    buildSummaryRow(
      "last-month",
      "Last Month",
      surveyFilteredResponses.filter((r) =>
        inRange(parseDayTimestamp(r.startTime), lastMonthStartTs, todayTs)
      ),
      surveyFilteredTickets.filter((t) =>
        inRange(parseDayTimestamp(t.raisedOn), lastMonthStartTs, todayTs)
      ),
      todayTs
    ),
  ];

  const { promoters, passives, detractors, nps: overallNps } =
    calculateNps(filteredResponses);

  const orderedSelectedSurveys = DASHBOARD_SURVEY_OPTIONS.filter((s) =>
    surveySet.has(s)
  );

  const surveyNpsList: SurveyNpsBreakdown[] = orderedSelectedSurveys.map(
    (surveyName) => {
      const items = filteredResponses.filter((r) => r.surveyName === surveyName);
      const calc = calculateNps(items);
      return {
        surveyName,
        nps: calc.nps,
        ratedCount: calc.rated,
        totalResponses: items.length,
        promoters: calc.promoters,
        passives: calc.passives,
        detractors: calc.detractors,
      };
    }
  );

  const partiallyCompleted = filteredResponses.filter(
    (r) => r.surveyStatus === "PARTIALLY - COMPLETED"
  ).length;
  const fullyCompleted = filteredResponses.filter(
    (r) => r.surveyStatus === "FULLY-COMPLETED"
  ).length;
  const totalResponses = filteredResponses.length;
  const completionRate =
    totalResponses > 0
      ? Number(((fullyCompleted / totalResponses) * 100).toFixed(2))
      : 0;

  // Group Survey Responses by Month
  const monthMap = new Map<string, MonthlySurveySeriesRow>();
  filteredResponses.forEach((r) => {
    const ts = parseDayTimestamp(r.startTime);
    if (ts === null) return;
    const d = new Date(ts);
    const monthKey = format(d, "yyyy-MM");
    const monthLabel = format(d, "MMMM yyyy");
    if (!monthMap.has(monthKey)) {
      const initialValues: Record<string, number> = {};
      orderedSelectedSurveys.forEach((s) => {
        initialValues[s] = 0;
      });
      monthMap.set(monthKey, { monthKey, monthLabel, values: initialValues });
    }
    const bucket = monthMap.get(monthKey)!;
    bucket.values[r.surveyName] = (bucket.values[r.surveyName] ?? 0) + 1;
  });

  const monthlyResponses = Array.from(monthMap.values()).sort((a, b) =>
    a.monthKey.localeCompare(b.monthKey)
  );

  // Survey Created & Closed Tickets Comparison
  const surveyTicketComparison: SurveyTicketsComparisonRow[] =
    orderedSelectedSurveys.map((surveyName) => {
      const matching = filteredTickets.filter((t) => t.surveyName === surveyName);
      return {
        surveyName,
        created: matching.length,
        closed: matching.filter((t) => t.status === "Closed").length,
      };
    });

  // Ticket Status Summary & Donut
  const closedCount = filteredTickets.filter((t) => t.status === "Closed").length;
  const inProgressCount = filteredTickets.filter(
    (t) => t.status === "In Progress"
  ).length;
  const openCount = filteredTickets.filter((t) => t.status === "Open").length;
  const delayedCount = filteredTickets.filter((t) => {
    if (t.status === "Closed") return false;
    const deadlineTs = parseDayTimestamp(t.deadLine);
    return deadlineTs !== null && deadlineTs < todayTs;
  }).length;

  const ticketStatusBreakdown: TicketStatusSummaryRow[] = [
    { key: "closed", label: "Closed", count: closedCount, color: "#08805e" },
    {
      key: "inProgress",
      label: "In Progress",
      count: inProgressCount,
      color: "#1861ae",
    },
    { key: "open", label: "Open", count: openCount, color: "#f59e0b" },
    { key: "delayed", label: "Delayed", count: delayedCount, color: "#ef4444" },
  ];

  // Category-wise Ticket Status
  const categoryMap = new Map<string, CategoryTicketStatusRow>();
  filteredTickets.forEach((t) => {
    const cat = t.ticketCategory.trim();
    if (!categoryMap.has(cat)) {
      categoryMap.set(cat, { category: cat, closed: 0, inProgress: 0, open: 0 });
    }
    const row = categoryMap.get(cat)!;
    if (t.status === "Closed") row.closed += 1;
    else if (t.status === "In Progress") row.inProgress += 1;
    else row.open += 1;
  });

  const categoryTicketStatus = Array.from(categoryMap.values()).sort(
    (a, b) =>
      b.closed + b.inProgress + b.open - (a.closed + a.inProgress + a.open)
  );

  return {
    filteredResponses,
    filteredTickets,
    summaryRows,
    promoters,
    passives,
    detractors,
    overallNps,
    surveyNpsList,
    partiallyCompleted,
    fullyCompleted,
    totalResponses,
    completionRate,
    monthlyResponses,
    surveyTicketComparison,
    ticketStatusBreakdown,
    totalTickets: filteredTickets.length,
    categoryTicketStatus,
  };
}
