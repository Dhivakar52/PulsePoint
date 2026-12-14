import { INBOX_RECORDS, type InboxRecord } from "@/mocks/inbox.mock";
import { INVITE_RECORDS, type InviteRecord } from "@/mocks/invite.mock";
import { REDEMPTION_RECORDS, type RedemptionRecord } from "@/mocks/redemption.mock";
import {
  SEARCH_PATIENT_RECORDS,
  type SearchPatientRecord,
} from "@/mocks/searchPatient.mock";
import {
  SURVEY_RESPONSE_RECORDS,
  type SurveyResponseRecord,
} from "@/mocks/surveyResponse.mock";
import { TICKET_RECORDS, type TicketRecord } from "@/mocks/ticket.mock";

/**
 * Retrieve a record by ID across Inbox, Invite, Redemption, Search Patient,
 * Ticket, and Survey Response modules without duplicating lookup logic.
 */
export async function fetchInboxRecordById(
  ticketNo: string
): Promise<InboxRecord | null> {
  const key = ticketNo.trim().toLowerCase();
  if (!key) return null;
  return (
    INBOX_RECORDS.find((item) => item.ticketNo.trim().toLowerCase() === key) ??
    null
  );
}

export async function fetchInviteRecordById(
  inviteId: string
): Promise<InviteRecord | null> {
  const key = inviteId.trim();
  if (!key) return null;
  return INVITE_RECORDS.find((item) => item.inviteId === key) ?? null;
}

export async function fetchRedemptionRecordById(
  uhidNo: string
): Promise<RedemptionRecord | null> {
  const key = uhidNo.trim();
  if (!key) return null;
  return REDEMPTION_RECORDS.find((item) => item.uhidNo === key) ?? null;
}

export async function fetchSearchPatientRecordById(
  uhidNo: string
): Promise<SearchPatientRecord | null> {
  const key = uhidNo.trim();
  if (!key) return null;
  return SEARCH_PATIENT_RECORDS.find((item) => item.uhidNo === key) ?? null;
}

export async function fetchTicketRecordById(
  ticketNo: string,
  records: readonly TicketRecord[] = TICKET_RECORDS
): Promise<TicketRecord | null> {
  const key = ticketNo.trim().toLowerCase();
  if (!key) return null;
  return (
    records.find((item) => item.ticketNo.trim().toLowerCase() === key) ?? null
  );
}

export async function fetchSurveyResponseRecordById(
  sNo: number,
  records: readonly SurveyResponseRecord[] = SURVEY_RESPONSE_RECORDS
): Promise<SurveyResponseRecord | null> {
  if (!Number.isInteger(sNo) || sNo <= 0) return null;
  return records.find((item) => item.sNo === sNo) ?? null;
}
