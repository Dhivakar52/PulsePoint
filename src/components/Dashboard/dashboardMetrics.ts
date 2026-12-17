import { format, isValid, parse } from "date-fns";
import type { PulsePointDashboardDto } from "@/services/servicesApi";

export const SURVEY_SERIES_COLORS: readonly string[] = [
  "#08805e",
  "#047457",
  "#4f46e5",
  "#0ea5e9",
  "#f59e0b",
  "#8b5cf6",
  "#ec4899",
  "#14b8a6",
  "#f97316",
  "#6366f1",
  "#84cc16",
];

export interface DashboardDateRange {
  from: Date;
  to: Date;
}

export interface DashboardSurveyOption {
  id: string;
  name: string;
}

export interface SurveySummaryRow {
  id: string;
  timePeriod: string;
  uniquePatient: number | string;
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
  surveyId: string;
  surveyName: string;
  shortName: string;
  nps: number | null;
}

export interface MonthlySurveySeriesItem {
  key: string;
  label: string;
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
  monthlySurveySeries: MonthlySurveySeriesItem[];
  monthlyResponses: MonthlySurveySeriesRow[];
  surveyTicketComparison: SurveyTicketsComparisonRow[];
  ticketStatusBreakdown: TicketStatusSummaryRow[];
  totalTickets: number;
  categoryTicketStatus: CategoryTicketStatusRow[];
}

export const EMPTY_DASHBOARD_METRICS: DashboardMetrics = {
  summaryRows: [],
  promoters: 0,
  passives: 0,
  detractors: 0,
  overallNps: null,
  surveyNpsList: [],
  partiallyCompleted: 0,
  fullyCompleted: 0,
  totalResponses: 0,
  completionRate: 0,
  monthlySurveySeries: [],
  monthlyResponses: [],
  surveyTicketComparison: [],
  ticketStatusBreakdown: [
    { key: "closed", label: "Closed", count: 0, color: "#08805e" },
    { key: "inProgress", label: "In Progress", count: 0, color: "#047457" },
    { key: "completed", label: "Completed", count: 0, color: "#0ea5e9" },
    { key: "reAssigned", label: "ReAssigned", count: 0, color: "#8b5cf6" },
    { key: "reOpened", label: "ReOpened", count: 0, color: "#f59e0b" },
    { key: "delayed", label: "Delayed", count: 0, color: "#ef4444" },
  ],
  totalTickets: 0,
  categoryTicketStatus: [],
};

const toInt = (value: unknown): number => {
  if (typeof value === "number") {
    return Number.isFinite(value) ? Math.trunc(value) : 0;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed || trimmed === "-") return 0;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? Math.trunc(parsed) : 0;
  }
  return 0;
};

const toNullableNumber = (value: unknown): number | null => {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed || trimmed === "-") return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

const parseMonthKey = (monthLabel: string, fallbackIndex: number): string => {
  const trimmed = monthLabel.trim();
  const formats = ["MMMM yyyy", "MMM yyyy", "MM-yyyy", "yyyy-MM"];
  for (const fmt of formats) {
    const parsed = parse(trimmed, fmt, new Date(2000, 0, 1));
    if (isValid(parsed)) {
      return format(parsed, "yyyy-MM");
    }
  }
  return `9999-${String(fallbackIndex).padStart(4, "0")}-${trimmed}`;
};

export function mapDashboardDtoToMetrics(
  dto: PulsePointDashboardDto | null | undefined
): DashboardMetrics {
  if (!dto) return EMPTY_DASHBOARD_METRICS;

  const summaryRows: SurveySummaryRow[] = (dto.TimeFrames ?? []).map(
    (tf, idx) => {
      const period = String(tf.TimePeriod ?? "").trim() || `Period ${idx + 1}`;
      const rawInvoice = String(tf.TotalInvoice ?? "").trim();
      const uniquePatient =
        rawInvoice && rawInvoice !== "-" && Number.isFinite(Number(rawInvoice))
          ? Number(rawInvoice)
          : rawInvoice || "-";

      const rawTotalWithoutStarted = tf.TotalSurveysWithoutStarted;
      const totalSurveys =
        rawTotalWithoutStarted !== null &&
        rawTotalWithoutStarted !== undefined &&
        String(rawTotalWithoutStarted).trim() !== ""
          ? toInt(rawTotalWithoutStarted)
          : toInt(tf.TotalSurveys);

      return {
        id: `${period}-${idx}`,
        timePeriod: period,
        uniquePatient,
        surveyCompleted: toInt(tf.SurveyCompleted),
        surveyPartial: toInt(tf.SurveyPartial),
        totalSurveys,
        nps: toNullableNumber(tf.NPS_Score),
        actionCreated: toInt(tf.ActionCreated),
        actionClosed: toInt(tf.ActionClosed),
        actionOngoing: toInt(tf.ActionInProgress),
        actionDelayed: toInt(tf.ActionDelayed),
      };
    }
  );

  const npsEntry = dto.NSPRating?.[0];
  const promoters = toInt(npsEntry?.Promoters ?? dto.Promoters);
  const passives = toInt(npsEntry?.Passives ?? dto.Passives);
  const detractors = toInt(npsEntry?.Detractors ?? dto.Detractors);
  const ratedTotal = promoters + passives + detractors;
  const overallNps =
    ratedTotal > 0
      ? Number((((promoters - detractors) / ratedTotal) * 100).toFixed(2))
      : (summaryRows[0]?.nps ?? null);

  const surveyNpsList: SurveyNpsBreakdown[] = (
    dto.SurveyWiseNPSRating ?? []
  ).map((item, idx) => {
    const surveyName =
      String(item.SurveyName ?? "").trim() ||
      String(item.SurveyShortName ?? "").trim() ||
      `Survey ${idx + 1}`;
    const shortName =
      String(item.SurveyShortName ?? "").trim() || surveyName;
    const surveyId =
      String(item.SurveySparrowID ?? "").trim() || `${surveyName}-${idx}`;

    return {
      surveyId,
      surveyName,
      shortName,
      nps: toNullableNumber(item.NPS_Score),
    };
  });

  const partiallyCompleted = toInt(dto.SurveyPartial);
  const fullyCompleted = toInt(dto.SurveyCompleted);
  const startedCount = toInt(dto.SurveyStarted);
  const firstFrameTotal = summaryRows[0]?.totalSurveys ?? 0;
  const totalResponses =
    firstFrameTotal > 0
      ? firstFrameTotal
      : fullyCompleted + partiallyCompleted + startedCount;
  const completionRate =
    toNullableNumber(dto.SurveyCompletionRate) ??
    (totalResponses > 0
      ? Number(((fullyCompleted / totalResponses) * 100).toFixed(2))
      : 0);

  // Month-wise Survey Responses
  const seriesMap = new Map<string, MonthlySurveySeriesItem>();
  const monthMap = new Map<string, MonthlySurveySeriesRow>();

  (dto.MonthWiseResponse ?? []).forEach((item, idx) => {
    const monthLabel = String(item.MonthYear ?? "").trim();
    const surveyLabel = String(item.SurveyName ?? "").trim();
    if (!monthLabel || !surveyLabel) return;

    const seriesKey =
      String(item.SurveySparrowID ?? "").trim() || surveyLabel;
    if (!seriesMap.has(seriesKey)) {
      seriesMap.set(seriesKey, { key: seriesKey, label: surveyLabel });
    }

    const monthKey = parseMonthKey(monthLabel, idx);
    if (!monthMap.has(monthKey)) {
      monthMap.set(monthKey, {
        monthKey,
        monthLabel,
        values: {},
      });
    }

    const bucket = monthMap.get(monthKey)!;
    bucket.values[seriesKey] =
      (bucket.values[seriesKey] ?? 0) + toInt(item.NoOfResponse);
  });

  const monthlySurveySeries = Array.from(seriesMap.values());
  const monthlyResponses = Array.from(monthMap.values())
    .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
    .map((row) => {
      const normalizedValues: Record<string, number> = {};
      monthlySurveySeries.forEach((s) => {
        normalizedValues[s.key] = row.values[s.key] ?? 0;
      });
      return {
        ...row,
        values: normalizedValues,
      };
    });

  // Survey-wise Created & Closed Tickets
  const surveyTicketComparison: SurveyTicketsComparisonRow[] = (
    dto.SurveyWiseTicket ?? []
  ).map((item) => ({
    surveyName:
      String(item.SurveyShortName ?? "").trim() ||
      String(item.SurveyName ?? "").trim() ||
      "Unknown Survey",
    created: toInt(item.ActionGenerated),
    closed: toInt(item.ActionClosed),
  }));

  // Ticket Status Breakdown from Cards (with top-level DTO fallbacks)
  const cardMap = new Map<string, number>();
  (dto.Cards ?? []).forEach((card) => {
    const key = String(card.Status ?? "").trim().toLowerCase();
    if (key) {
      cardMap.set(key, toInt(card.NoOfTickets));
    }
  });

  const getCardCount = (statusName: string, fallback: unknown): number => {
    const normalized = statusName.toLowerCase();
    if (cardMap.has(normalized)) {
      return cardMap.get(normalized)!;
    }
    return toInt(fallback);
  };

  const generatedCount = getCardCount("Action Generated", dto.ActionGenerated);
  const closedCount = getCardCount("Action Closed", dto.ActionClosed);
  const inProgressCount = getCardCount(
    "Action In Progress",
    dto.ActionInProgress
  );
  const completedCount = getCardCount("Action Completed", dto.ActionCompleted);
  const reAssignedCount = getCardCount(
    "Action ReAssigned",
    dto.ActionReAssigned
  );
  const reOpenedCount = getCardCount("Action ReOpened", dto.ActionReOpened);
  const delayedCount = getCardCount("Action Delayed", dto.ActionDelayed);

  const ticketStatusBreakdown: TicketStatusSummaryRow[] = [
    { key: "closed", label: "Closed", count: closedCount, color: "#08805e" },
    {
      key: "inProgress",
      label: "In Progress",
      count: inProgressCount,
      color: "#047457",
    },
    {
      key: "completed",
      label: "Completed",
      count: completedCount,
      color: "#0ea5e9",
    },
    {
      key: "reAssigned",
      label: "ReAssigned",
      count: reAssignedCount,
      color: "#8b5cf6",
    },
    {
      key: "reOpened",
      label: "ReOpened",
      count: reOpenedCount,
      color: "#f59e0b",
    },
    {
      key: "delayed",
      label: "Delayed",
      count: delayedCount,
      color: "#ef4444",
    },
  ];

  const workflowTotal =
    closedCount +
    inProgressCount +
    completedCount +
    reAssignedCount +
    reOpenedCount;
  const totalTickets = generatedCount > 0 ? generatedCount : workflowTotal;

  // Category-wise Ticket Status
  const categoryTicketStatus: CategoryTicketStatusRow[] = (
    dto.CategoryWiseTicket ?? []
  )
    .map((item) => ({
      category: String(item.LookupValue ?? "").trim() || "Uncategorized",
      closed: toInt(item.ActionClosed),
      inProgress: toInt(item.ActionInProgress),
      open:
        toInt(item.ActionCompleted) +
        toInt(item.ActionReAssigned) +
        toInt(item.ActionReOpened),
    }))
    .sort(
      (a, b) =>
        b.closed + b.inProgress + b.open - (a.closed + a.inProgress + a.open)
    );

  return {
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
    monthlySurveySeries,
    monthlyResponses,
    surveyTicketComparison,
    ticketStatusBreakdown,
    totalTickets,
    categoryTicketStatus,
  };
}
