import { format, isValid, parse } from "date-fns";
import type {
  SurveyQuestionAnswer,
  SurveyResponseRecord,
} from "@/mocks/surveyResponse.mock";
import type {
  SurveyQuestionAnswerDto,
  SurveyResponseApiRecord,
} from "@/services/servicesApi";

export interface SurveyResponseServerFilters {
  ticketNo: string;
  uhidNo: string;
  billNo: string;
  patientName: string;
  surveyIds: string[];
  locIds: string[];
  surveyStatuses: string[];
  status: "" | "New" | "Opened";
  startDate: string;
  endDate: string;
}

export const QR_SURVEY_ID = "1000347841";

export const DEFAULT_SURVEY_STATUS_VALUES: readonly string[] = ["2", "3"];

export const SURVEY_COMPLETION_FILTER_OPTIONS = [
  { value: "1", label: "STARTED" },
  { value: "2", label: "PARTIALLY COMPLETED" },
  { value: "3", label: "FULLY COMPLETED" },
] as const;

export const SURVEY_REVIEW_STATUS_OPTIONS = ["New", "Opened"] as const;

export const createDefaultSurveyResponseFilters = (
  daysBack = 2
): SurveyResponseServerFilters => {
  const today = new Date();
  const start = new Date(today);
  start.setDate(today.getDate() - daysBack);
  return {
    ticketNo: "",
    uhidNo: "",
    billNo: "",
    patientName: "",
    surveyIds: [],
    locIds: [],
    surveyStatuses: [...DEFAULT_SURVEY_STATUS_VALUES],
    status: "",
    startDate: format(start, "yyyy-MM-dd"),
    endDate: format(today, "yyyy-MM-dd"),
  };
};

export const EMPTY_SURVEY_RESPONSE_SERVER_FILTERS: SurveyResponseServerFilters = {
  ticketNo: "",
  uhidNo: "",
  billNo: "",
  patientName: "",
  surveyIds: [],
  locIds: [],
  surveyStatuses: [...DEFAULT_SURVEY_STATUS_VALUES],
  status: "",
  startDate: "",
  endDate: "",
};

/**
 * Convert YYYY-MM-DD (DatePicker value) or DD-MM-YYYY to DD-MM-YYYY expected by
 * PulsePoint.API's Utility.ConvertDateToString.
 */
export const formatIsoToApiDDMMYYYY = (value?: string | null): string => {
  const trimmed = String(value ?? "").trim();
  if (!trimmed) return "";

  if (/^\d{2}-\d{2}-\d{4}$/.test(trimmed)) {
    return trimmed;
  }

  const parsedIso = parse(trimmed, "yyyy-MM-dd", new Date(2000, 0, 1));
  if (isValid(parsedIso)) {
    return format(parsedIso, "dd-MM-yyyy");
  }

  return trimmed;
};

const cleanDisplayText = (
  value: unknown,
  fallback = "-"
): string => {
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

export const mapSurveyResponseApiRecord = (
  item: SurveyResponseApiRecord,
  index: number,
  pageNo: number,
  pageSize: number
): SurveyResponseRecord => {
  const serialNo = (pageNo - 1) * pageSize + index + 1;
  const inviteId = cleanIdText(item.PatientInviteID) || "-";
  const reviewedRaw = String(item.Reviewed ?? "").trim().toLowerCase();
  const status: "New" | "Opened" =
    reviewedRaw === "opened" || item.IsReviewed === true ? "Opened" : "New";

  const ignoreRaw = String(item.IgnoreTicket ?? "").trim().toLowerCase();
  const na =
    item.IsIgnoreTicket === true || ignoreRaw === "not applicable" ? "Yes" : "";

  const cautionRaw = String(item.Caution ?? "").trim().toLowerCase();
  const caution = cautionRaw === "yes" || cautionRaw === "true";

  const ticketStatusText = String(item.TicketStatus ?? "").trim();
  const npsRaw = cleanDisplayText(item.NSPRating, "-");

  return {
    sNo: serialNo,
    patientSurveyId:
      item.PatientSurveyID != null ? Number(item.PatientSurveyID) : undefined,
    surveyResponseDataId:
      item.SurveyResponseDataID != null
        ? Number(item.SurveyResponseDataID)
        : undefined,
    surveySparrowId:
      item.SurveySparrowID != null ? Number(item.SurveySparrowID) : undefined,
    tenantId: item.TenantID != null ? Number(item.TenantID) : undefined,
    patientTicketId:
      item.PatientTicketID != null ? Number(item.PatientTicketID) : null,
    ticketStatusId: item.StatusID != null ? Number(item.StatusID) : null,
    isTicketCreation: item.IsTicketCreation ?? true,
    isIgnoreTicket: item.IsIgnoreTicket ?? false,
    surveyName: cleanDisplayText(
      item.SurveyName ?? item.SurveyShortName,
      "-"
    ),
    startTime: cleanDisplayText(item.StartTime, "-"),
    submittedTime: cleanDisplayText(item.SubmittedTime, "-"),
    completedTime: cleanDisplayText(item.CompletedTime, "-"),
    npsRating: npsRaw,
    l1Reason: cleanDisplayText(item.L1Reason, "-"),
    l2Reason: cleanDisplayText(item.L2Reason, "-"),
    uhidNo: cleanIdText(item.UHID),
    globalUhidNo: cleanIdText(item.GlobalUHID),
    patientName: cleanDisplayText(item.PatientName, "-"),
    department: cleanDisplayText(item.DepartmentName, "-"),
    phoneNumber: cleanDisplayText(item.PhoneNumber, "-"),
    billNo: cleanIdText(item.BillNo),
    surveyStatus: cleanDisplayText(item.State, "-"),
    inviteId,
    qrLocation: cleanDisplayText(item.QRLocation, "-"),
    caution,
    csatAverage: cleanDisplayText(item.CSATAverage, "-"),
    status,
    ticketStatus: ticketStatusText || undefined,
    na,
    verbatim: cleanDisplayText(item.Verbatim, "-"),
    ageGender: cleanDisplayText(item.AgeGender, "-"),
    doctor: cleanDisplayText(item.DoctorName, "-"),
    invoiceType: cleanDisplayText(item.InvoiceType, "-"),
    invoiceDate: cleanDisplayText(item.InvoiceDate, "-"),
    email: cleanDisplayText(item.Email, "-"),
    visitType: cleanDisplayText(item.VisitType, "-"),
  };
};

const formatAnswerValue = (dto: SurveyQuestionAnswerDto): string => {
  if (dto.skipped === "true" || dto.skipped === true) {
    return "-";
  }
  const raw = dto.answer;
  if (raw === null || raw === undefined) return "-";

  if (Array.isArray(raw)) {
    const joined = raw.map((v) => String(v ?? "").trim()).filter(Boolean).join(", ");
    return joined || "-";
  }

  if (typeof raw === "object") {
    try {
      return JSON.stringify(raw);
    } catch {
      return "-";
    }
  }

  const str = String(raw).trim();
  if (!str) return "-";
  if (str === "builder.yes_no.yes") return "Yes";
  if (str === "builder.yes_no.no") return "No";
  return str;
};

export const mapSurveyQuestionDtos = (
  dtos: readonly SurveyQuestionAnswerDto[]
): SurveyQuestionAnswer[] =>
  dtos.map((dto, index) => ({
    number: index + 1,
    question: String(dto.question ?? "").trim() || `Question ${index + 1}`,
    answer: formatAnswerValue(dto),
    ratingScale: dto.rating_scale != null ? String(dto.rating_scale) : null,
  }));
