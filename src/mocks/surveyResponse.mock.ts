import type { TicketWorkflowStatus } from '@/mocks/ticket.mock';

export const SURVEY_RESPONSE_COMPLETION_OPTIONS = [
  'FULLY-COMPLETED',
  'PARTIALLY - COMPLETED',
] as const;

export const SURVEY_RESPONSE_STATUS_OPTIONS = ['New', 'Opened'] as const;

export type SurveyResponseCompletionStatus =
  (typeof SURVEY_RESPONSE_COMPLETION_OPTIONS)[number];
export type SurveyResponseWorkflowStatus =
  (typeof SURVEY_RESPONSE_STATUS_OPTIONS)[number];
export type SurveyResponseTicketStatus = TicketWorkflowStatus;

export interface SurveyQuestionAnswer {
  number: number;
  question: string;
  answer: string;
  ratingScale?: string | null;
}

export interface SurveyResponseRecord {
  sNo: number;
  patientSurveyId?: number;
  surveyResponseDataId?: number;
  surveySparrowId?: number;
  tenantId?: number;
  patientTicketId?: number | null;
  ticketStatusId?: number | null;
  isTicketCreation?: boolean;
  isIgnoreTicket?: boolean;
  surveyName: string;
  startTime: string;
  submittedTime: string;
  completedTime: string;
  npsRating: string;
  l1Reason: string;
  l2Reason: string;
  uhidNo: string;
  globalUhidNo: string;
  patientName: string;
  department: string;
  phoneNumber: string;
  billNo: string;
  surveyStatus: string;
  inviteId: string;
  qrLocation: string;
  caution: boolean;
  csatAverage: string;
  status: SurveyResponseWorkflowStatus;
  ticketStatus?: string;
  na: string;
  verbatim: string;
  ageGender?: string;
  doctor?: string;
  invoiceType?: string;
  invoiceDate?: string;
  email?: string;
  visitType?: string;
  questions?: SurveyQuestionAnswer[];
}

export interface SurveyResponseFilterValues {
  uhidNo: string;
  billNo: string;
  patientName: string;
  surveyName: string;
  surveyStatus: string;
  status: string;
  ticketStatuses?: string[];
  startDate: string;
  endDate: string;
}
