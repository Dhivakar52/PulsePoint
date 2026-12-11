import type {
  SurveyQuestionAnswer,
  SurveyResponseRecord,
} from "@/mocks/surveyResponse.mock";
import { SURVEY_RESPONSE_RECORDS } from "@/mocks/surveyResponse.mock";
import type { TicketRecord } from "@/mocks/ticket.mock";

const CATEGORY_TO_L2_REASON: Record<string, string> = {
  "Hygiene/ Cleanliness": "Cleanliness - Common Areas",
  "Billing / Discharge": "Discharge Billing Summary Delay",
  "Waiting Time": "OPD Consultation Queue Delay",
  Pharmacy: "Pharmacy Counter Turnaround",
  "Doc Consultation": "Doctor Consultation Experience",
  Diagnostics: "Diagnostic Lab Report Delay",
  "Nursing Care": "Ward Nursing Support",
  Registration: "Registration Desk Assistance",
  "Dietary Services": "Dietary Meal Schedule",
  "Staff Behavior": "Front Office Staff Support",
};

const CATEGORY_TO_DEPARTMENT: Record<string, string> = {
  "Hygiene/ Cleanliness": "Medical Gastroenterology",
  "Billing / Discharge": "Inpatient Billing & Care",
  "Waiting Time": "General Medicine",
  Pharmacy: "Clinical Pharmacy",
  "Doc Consultation": "General Surgery",
  Diagnostics: "Laboratory & Diagnostics",
  "Nursing Care": "Inpatient Ward Care",
  Registration: "Outpatient Registration",
  "Dietary Services": "Nutrition & Dietetics",
  "Staff Behavior": "Orthopedics",
};

const SAMPLE_DOCTORS = [
  "Dr. Rajesh N.A",
  "Dr. Priya Subramanian",
  "Dr. Anand Kumar",
  "Dr. Kavitha Venkat",
  "Dr. Suresh Babu",
] as const;

const SAMPLE_AGES = [
  "28/Male",
  "34/Female",
  "42/Male",
  "51/Female",
  "37/Male",
  "45/Female",
] as const;

export interface TicketDetailMetadata {
  assigneeEmail: string;
  description: string;
  workflowStatusLabel: string;
}

/**
 * Derive realistic hospital assignee email and detailed description for the View Tickets tab.
 */
export const getTicketDetailMetadata = (
  ticket: TicketRecord
): TicketDetailMetadata => {
  const emailHandle = ticket.assignedTo
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.+|\.+$/g, "");

  return {
    assigneeEmail: emailHandle
      ? `${emailHandle}@srmglobalhospital.com`
      : "support@srmglobalhospital.com",
    description: ticket.response
      ? `${ticket.response} (Category: ${ticket.ticketCategory}, Priority: ${ticket.priority}, SLA Deadline: ${ticket.deadLine})`
      : "-",
    workflowStatusLabel: ticket.workflowStatus ?? ticket.status,
  };
};

/**
 * Return all tickets belonging to the same patient/UHID for the Ticket No selector.
 */
export const getRelatedTicketsForPatient = (
  ticket: TicketRecord,
  allTickets: readonly TicketRecord[]
): TicketRecord[] => {
  const matching = allTickets.filter((item) => item.uhidNo === ticket.uhidNo);
  if (matching.length === 0) return [ticket];
  return matching;
};

/**
 * Resolve a SurveyResponseRecord linked to the clicked ticket so Ticket's
 * View Response panel reuses Survey Response's exact Patient Details + Q&A UI.
 */
export const getSurveyResponseForTicket = (
  ticket: TicketRecord,
  surveyResponses: readonly SurveyResponseRecord[] = SURVEY_RESPONSE_RECORDS
): SurveyResponseRecord => {
  const matched = surveyResponses.find(
    (resp) =>
      resp.uhidNo === ticket.uhidNo ||
      (Boolean(ticket.billNo) && resp.billNo === ticket.billNo)
  );
  if (matched) return matched;

  const csatBase = Math.max(
    1,
    Math.min(5, Math.round((ticket.npsRating / 10) * 4 + 1))
  );
  const csatRating = String(csatBase);
  const l2Reason =
    CATEGORY_TO_L2_REASON[ticket.ticketCategory] ?? ticket.ticketCategory ?? "-";
  const department =
    CATEGORY_TO_DEPARTMENT[ticket.ticketCategory] ?? "General Medicine";
  const emailHandle = ticket.patientName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.+|\.+$/g, "");
  const isIpBill = ticket.billNo.startsWith("IPB");

  const questions: SurveyQuestionAnswer[] = [
    {
      number: 1,
      question: "Hi, What service have you come to SRM Hospital for?",
      answer: isIpBill
        ? "Inpatient Admission,Doctor Consultation"
        : "Doctor Consultation,Lab/Radiology Tests,Pharmacy",
    },
    {
      number: 2,
      question:
        "Based on your recent experience, How likely are you to recommend SRM Medical College Hospital to your friends, family or colleagues? ( 0=????) (10=????)",
      answer: String(ticket.npsRating),
    },
    {
      number: 3,
      question:
        "Please select your reason for scoring us $Question_1004575736",
      answer: ticket.ticketCategory || "-",
    },
    {
      number: 4,
      question: `What was the key reason within ${ticket.ticketCategory || "Hospital Experience"} for your feedback?`,
      answer: ticket.response || l2Reason,
    },
    {
      number: 5,
      question: "How would you rate the Registration process?",
      answer: csatRating,
    },
    {
      number: 6,
      question:
        "Post registration, how would you rate the Waiting Period for consulting with a doctor?",
      answer:
        ticket.ticketCategory === "Waiting Time"
          ? String(Math.max(1, csatBase - 1))
          : csatRating,
    },
    {
      number: 7,
      question: "How would you rate the Doctor Consultation?",
      answer: String(Math.min(5, csatBase + 1)),
    },
    {
      number: 8,
      question:
        "How would you rate the Professional services offered by Nurses ?",
      answer: csatRating,
    },
    {
      number: 9,
      question: "How did you feel about the Hospital Upkeep/ Hygiene & Amenities ?",
      answer:
        ticket.ticketCategory === "Hygiene/ Cleanliness"
          ? String(Math.max(1, csatBase - 1))
          : csatRating,
    },
  ];

  return {
    sNo: ticket.sNo,
    surveyName: ticket.surveyName,
    startTime: `${ticket.raisedOn} 10:15`,
    submittedTime: `${ticket.raisedOn} 10:22`,
    completedTime: `${ticket.raisedOn} 10:25`,
    npsRating: String(ticket.npsRating),
    l1Reason: ticket.ticketCategory || "-",
    l2Reason,
    uhidNo: ticket.uhidNo,
    globalUhidNo: ticket.globalUhidNo,
    patientName: ticket.patientName,
    department,
    phoneNumber: `98400${String(10000 + ticket.sNo).slice(-5)}`,
    billNo: ticket.billNo,
    surveyStatus: "FULLY-COMPLETED",
    inviteId: ticket.globalUhidNo,
    qrLocation: "-",
    caution: ticket.npsRating <= 4,
    csatAverage: csatBase.toFixed(2),
    status: "Opened",
    na: "",
    verbatim: ticket.response,
    ageGender: SAMPLE_AGES[(ticket.sNo - 1) % SAMPLE_AGES.length],
    doctor: SAMPLE_DOCTORS[(ticket.sNo - 1) % SAMPLE_DOCTORS.length],
    invoiceType: isIpBill ? "IP Billing" : ticket.billNo ? "OP Billing" : "-",
    invoiceDate: ticket.raisedOn,
    email: emailHandle ? `${emailHandle}@example.com` : "-",
    visitType: isIpBill ? "IPD Visit" : "New Visit",
    questions,
  };
};
