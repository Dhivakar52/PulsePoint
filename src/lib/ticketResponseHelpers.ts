import type { SurveyResponseRecord } from "@/mocks/surveyResponse.mock";
import type { TicketRecord } from "@/mocks/ticket.mock";

export interface TicketDetailMetadata {
  assigneeEmail: string;
  description: string;
  workflowStatusLabel: string;
}

/**
 * Derive assignee email and summary description for the View Tickets tab.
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
    assigneeEmail: ticket.assigneeEmail?.trim()
      ? ticket.assigneeEmail.trim()
      : emailHandle
        ? `${emailHandle}@srmglobalhospital.com`
        : "-",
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
 * View Response panel displays available patient & ticket fields cleanly.
 */
export const getSurveyResponseForTicket = (
  ticket: TicketRecord,
  surveyResponses: readonly SurveyResponseRecord[] = []
): SurveyResponseRecord => {
  const matched = surveyResponses.find(
    (resp) =>
      resp.uhidNo === ticket.uhidNo ||
      (Boolean(ticket.billNo) && resp.billNo === ticket.billNo)
  );
  if (matched) return matched;

  const numericNps = Number(ticket.npsRating);

  return {
    sNo: ticket.sNo,
    surveyName: ticket.surveyName,
    startTime: ticket.raisedOn || "-",
    submittedTime: "-",
    completedTime: "-",
    npsRating: String(ticket.npsRating ?? "-"),
    l1Reason: ticket.ticketCategory || "-",
    l2Reason: "-",
    uhidNo: ticket.uhidNo,
    globalUhidNo: ticket.globalUhidNo,
    patientName: ticket.patientName,
    department: "-",
    phoneNumber: "-",
    billNo: ticket.billNo,
    surveyStatus: "-",
    inviteId: ticket.globalUhidNo,
    qrLocation: "-",
    caution: Number.isFinite(numericNps) && numericNps <= 4,
    csatAverage: "-",
    status: "Opened",
    na: "",
    verbatim: ticket.response || "-",
    ageGender: "-",
    doctor: "-",
    invoiceType: "-",
    invoiceDate: ticket.raisedOn || "-",
    email: "-",
    visitType: "-",
    questions: [],
    patientSurveyId: ticket.patientSurveyId,
  };
};
