import type { InboxRecord } from "@/mocks/inbox.mock";
import type { InviteRecord } from "@/mocks/invite.mock";
import type { RedemptionRecord } from "@/mocks/redemption.mock";
import type { SearchPatientRecord } from "@/mocks/searchPatient.mock";
import type { SurveyResponseRecord } from "@/mocks/surveyResponse.mock";
import type { TicketRecord } from "@/mocks/ticket.mock";

/**
 * Retrieve a record by ID across Inbox, Invite, Redemption, Search Patient,
 * Ticket, and Survey Response modules without duplicating lookup logic.
 */
export async function fetchInboxRecordById(
  ticketNo: string,
  records: readonly InboxRecord[] = []
): Promise<InboxRecord | null> {
  const key = ticketNo.trim().toLowerCase();
  if (!key) return null;
  return (
    records.find(
      (item) =>
        item.notificationId !== undefined &&
        String(item.notificationId).toLowerCase() === key
    ) ??
    records.find((item) => String(item.sNo).toLowerCase() === key) ??
    records.find((item) => item.ticketNo.trim().toLowerCase() === key) ??
    null
  );
}

export async function fetchInviteRecordById(
  inviteId: string,
  records: readonly InviteRecord[] = []
): Promise<InviteRecord | null> {
  const key = inviteId.trim();
  if (!key) return null;
  return records.find((item) => item.inviteId === key) ?? null;
}

export async function fetchRedemptionRecordById(
  uhidNo: string,
  records: readonly RedemptionRecord[] = []
): Promise<RedemptionRecord | null> {
  const key = uhidNo.trim();
  if (!key) return null;
  return (
    records.find(
      (item) =>
        item.patientRedemptionId !== undefined &&
        String(item.patientRedemptionId) === key
    ) ??
    records.find((item) => String(item.sNo) === key) ??
    records.find((item) => item.uhidNo === key) ??
    null
  );
}

export async function fetchSearchPatientRecordById(
  uhidNo: string,
  records: readonly SearchPatientRecord[] = []
): Promise<SearchPatientRecord | null> {
  const key = uhidNo.trim();
  if (!key) return null;
  return (
    records.find((item) => String(item.sNo) === key) ??
    records.find((item) => item.uhidNo === key) ??
    null
  );
}

export async function fetchTicketRecordById(
  ticketNo: string,
  records: readonly TicketRecord[] = []
): Promise<TicketRecord | null> {
  const key = ticketNo.trim().toLowerCase();
  if (!key) return null;
  return (
    records.find((item) => item.ticketNo.trim().toLowerCase() === key) ?? null
  );
}

export async function fetchSurveyResponseRecordById(
  sNo: number,
  records: readonly SurveyResponseRecord[] = []
): Promise<SurveyResponseRecord | null> {
  if (!Number.isInteger(sNo) || sNo <= 0) return null;
  return records.find((item) => item.sNo === sNo) ?? null;
}
