import type { BadgeVariant } from "@/components/ui/badge";
import type { InboxRecord } from "@/mocks/inbox.mock";
import type { SurveyResponseRecord } from "@/mocks/surveyResponse.mock";
import type {
  TicketHistoryEntry,
  TicketPriority,
  TicketRecord,
  TicketTypeOption,
  TicketWorkflowStatus,
} from "@/mocks/ticket.mock";
import type {
  TicketApiRecord,
  TicketStatusHistoryApiRecord,
} from "@/services/servicesApi";

export interface TicketServerFilters {
  ticketNo: string;
  uhidNo: string;
  billNo: string;
  patientName: string;
  assignedToIds: string[];
  surveyId: string;
  startDate: string;
  endDate: string;
}

export const EMPTY_TICKET_SERVER_FILTERS: TicketServerFilters = {
  ticketNo: "",
  uhidNo: "",
  billNo: "",
  patientName: "",
  assignedToIds: [],
  surveyId: "",
  startDate: "",
  endDate: "",
};

const cleanDisplayText = (value: unknown, fallback = "-"): string => {
  if (value === null || value === undefined) return fallback;
  const str = String(value).trim();
  if (!str || str === "null" || str.startsWith("01-01-1900")) {
    return fallback;
  }
  return str;
};

const cleanIdText = (value: unknown): string => {
  if (value === null || value === undefined) return "";
  const str = String(value).trim();
  if (!str || str === "0" || str === "-1" || str === "null") {
    return "";
  }
  return str;
};

const normalizePriority = (value: unknown): TicketPriority => {
  const lower = String(value ?? "").trim().toLowerCase();
  if (lower === "high") return "High";
  if (lower === "low") return "Low";
  return "Medium";
};

const normalizeWorkflowStatus = (value: unknown): TicketWorkflowStatus => {
  const raw = String(value ?? "").trim();
  const lower = raw.toLowerCase();
  if (lower === "closed") return "Closed";
  if (lower === "completed") return "Completed";
  if (lower === "in progress") return "In Progress";
  if (lower === "re-opened" || lower === "reopened") return "Re-Opened";
  if (lower === "re-assign" || lower === "reassign") return "Re-Assign";
  if (lower === "delayed") return "Delayed";
  return "Assigned";
};

export const mapTicketApiRecord = (
  item: TicketApiRecord,
  index: number,
  pageNo: number,
  pageSize: number,
  ticketType: TicketTypeOption
): TicketRecord => {
  const serialNo = (pageNo - 1) * pageSize + index + 1;
  const patientTicketId =
    item.PatientTicketID != null ? Number(item.PatientTicketID) : undefined;
  const workflowStatus = normalizeWorkflowStatus(item.TicketStatus);
  const statusLabel = cleanDisplayText(item.TicketStatus, workflowStatus);
  const rawNps = item.NPSRating;
  const npsNumeric =
    rawNps !== null &&
    rawNps !== undefined &&
    String(rawNps).trim() !== "" &&
    String(rawNps).trim() !== "-" &&
    Number.isFinite(Number(rawNps))
      ? Number(rawNps)
      : cleanDisplayText(rawNps, "-");

  return {
    sNo: serialNo,
    patientTicketId,
    patientInviteId:
      item.PatientInviteID != null ? Number(item.PatientInviteID) : undefined,
    patientSurveyId:
      item.PatientSurveyID != null ? Number(item.PatientSurveyID) : undefined,
    surveySparrowId:
      item.SurveySparrowID != null ? Number(item.SurveySparrowID) : undefined,
    tenantId: item.TenantID != null ? Number(item.TenantID) : undefined,
    assignedToId:
      item.AssignedTo != null ? Number(item.AssignedTo) : undefined,
    statusId: item.StatusID != null ? Number(item.StatusID) : undefined,
    priorityId: item.PriorityID != null ? Number(item.PriorityID) : undefined,
    ticketCategoryId:
      item.TicketCategoryID != null ? Number(item.TicketCategoryID) : undefined,
    assigneeEmail: cleanDisplayText(item.Email ?? item.EmailID, ""),
    phoneNumber: cleanDisplayText(item.PhoneNumber ?? item.PhoneNo, "-"),
    maxDeadline: cleanDisplayText(item.MaxDeadline, ""),
    comments: cleanDisplayText(item.Comments, ""),
    isDelayed: item.IsDelayed === 1 || item.IsDelayed === true,
    ticketNo:
      patientTicketId != null ? String(patientTicketId) : `TKT-${serialNo}`,
    uhidNo: cleanIdText(item.UHID),
    globalUhidNo: cleanIdText(item.GlobalUHID),
    billNo: cleanIdText(item.BillNo),
    patientName: cleanDisplayText(item.PatientName, "-"),
    surveyName: cleanDisplayText(item.SurveyName, "-"),
    ticketCategory: cleanDisplayText(item.TicketCategory, "-"),
    raisedOn: cleanDisplayText(item.RaisedOn, "-"),
    priority: normalizePriority(item.Priority),
    assignedTo: cleanDisplayText(item.AssignedName, "-"),
    deadLine: cleanDisplayText(item.Deadline ?? item.AssignedDeadline, "-"),
    npsRating: npsNumeric,
    response: cleanDisplayText(item.TicketDesc, "-"),
    status: statusLabel,
    workflowStatus,
    ticketType,
  };
};

export const mapTicketHistoryApiRecord = (
  item: TicketStatusHistoryApiRecord,
  index: number
): TicketHistoryEntry => {
  const statusLabel = cleanDisplayText(item.PatientStatus, "Assigned");
  const lower = statusLabel.toLowerCase();
  let tone: TicketHistoryEntry["tone"] = "created";
  if (lower === "closed" || lower === "completed") tone = "closed";
  else if (lower === "in progress") tone = "progress";
  else if (lower === "assigned" || lower === "re-assign") tone = "assigned";

  const comments = cleanDisplayText(item.Comments, "");
  const assignedTo = cleanDisplayText(item.AssignedName, "");
  const deadline = cleanDisplayText(item.Deadline, "");

  const parts: string[] = [];
  if (assignedTo && assignedTo !== "-") {
    parts.push(`Assigned to ${assignedTo}`);
  }
  if (deadline && deadline !== "-") {
    parts.push(`Deadline: ${deadline}`);
  }
  if (comments) {
    parts.push(`Comments: ${comments}`);
  }

  return {
    id: `${item.PatientTicketID ?? "t"}-${item.StatusUpdatedAt ?? index}-${index}`,
    title: `Status: ${statusLabel}`,
    description: parts.join(" • ") || `Ticket moved to ${statusLabel}.`,
    actor: cleanDisplayText(item.UpdatedBy, "System"),
    timestamp: cleanDisplayText(item.UpdatedAt ?? item.TicketCreatedAt, "-"),
    statusAfter: statusLabel,
    tone,
  };
};

export const buildFallbackSurveyResponseFromTicket = (
  ticket: TicketRecord
): SurveyResponseRecord => ({
  sNo: ticket.sNo,
  patientSurveyId: ticket.patientSurveyId,
  surveySparrowId: ticket.surveySparrowId,
  tenantId: ticket.tenantId,
  patientTicketId: ticket.patientTicketId ?? null,
  surveyName: ticket.surveyName,
  startTime: ticket.raisedOn,
  submittedTime: ticket.raisedOn,
  completedTime: ticket.raisedOn,
  npsRating: String(ticket.npsRating ?? "-"),
  l1Reason: ticket.ticketCategory || "-",
  l2Reason: "-",
  uhidNo: ticket.uhidNo,
  globalUhidNo: ticket.globalUhidNo,
  patientName: ticket.patientName,
  department: "-",
  phoneNumber: ticket.phoneNumber || "-",
  billNo: ticket.billNo,
  surveyStatus: "FULLY-COMPLETED",
  inviteId:
    ticket.patientInviteId && ticket.patientInviteId > 0
      ? String(ticket.patientInviteId)
      : "-",
  qrLocation: "-",
  caution: false,
  csatAverage: "-",
  status: "Opened",
  ticketStatus: ticket.status,
  na: "",
  verbatim: ticket.response,
  ageGender: "-",
  doctor: "-",
  invoiceType: ticket.billNo?.startsWith("IPB")
    ? "IP Billing"
    : ticket.billNo
      ? "OP Billing"
      : "-",
  invoiceDate: "-",
  email: ticket.assigneeEmail || "-",
  visitType: ticket.billNo?.startsWith("IPB") ? "IPD Visit" : "OPD Visit",
});

export const getTicketStatusBadgeVariant = (status: string): BadgeVariant => {
  const lower = status.trim().toLowerCase();
  if (lower === "closed" || lower === "completed") return "success";
  if (lower === "in progress") return "info";
  if (lower === "delayed" || lower === "re-opened") return "danger";
  return "warning";
};

export const getHistoryDotClass = (tone: TicketHistoryEntry["tone"]): string => {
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

/**
 * Builds a minimal `TicketRecord` from an Inbox notification row so
 * `TicketRowDetailPanel` can open it in `My Tickets` (`ticketType = 1`) mode
 * and hydrate full details via `GET /Survey/EditTicket`.
 */
export const buildTicketRecordFromInbox = (
  record: InboxRecord,
  tenantId?: number
): TicketRecord | null => {
  const parsedTicketNo = Number(record.ticketNo);
  const patientTicketId =
    record.patientTicketId != null && record.patientTicketId > 0
      ? Number(record.patientTicketId)
      : Number.isInteger(parsedTicketNo) && parsedTicketNo > 0
        ? parsedTicketNo
        : undefined;

  if (!patientTicketId) {
    return null;
  }

  return {
    sNo: record.sNo,
    patientTicketId,
    patientSurveyId:
      record.patientSurveyId != null && record.patientSurveyId > 0
        ? Number(record.patientSurveyId)
        : undefined,
    tenantId,
    ticketNo: String(patientTicketId),
    uhidNo: "-",
    globalUhidNo: "-",
    billNo: "-",
    patientName: "-",
    surveyName: "-",
    ticketCategory: "-",
    raisedOn: record.notificationAt && record.notificationAt !== "-" ? record.notificationAt : "-",
    priority: "Medium",
    assignedTo: "-",
    deadLine: "-",
    npsRating: "-",
    response: record.notificationContent !== "-" ? record.notificationContent : "",
    status: "Assigned",
    workflowStatus: "Assigned",
    ticketType: "My Tickets",
  };
};
