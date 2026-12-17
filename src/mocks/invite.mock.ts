import { parseDayTimestamp, validateDateRangeOrder } from '@/lib/utils';

export type SurveyNameOption = string;

export interface InviteRecord {
  sNo: number;
  inviteId: string;
  uhidNo: string;
  patientName: string;
  billNo: string;
  surveyName: SurveyNameOption;
  firstInviteSentOn: string;
  secondInviteSentOn: string;
  thirdInviteSentOn: string;
  departmentName?: string;
  status?: string;
  inviteCreatedAt?: string;
  isResponded?: boolean;
}

export interface InviteFilterValues {
  uhidNo: string;
  billNo: string;
  patientName: string;
  surveyName: string;
  startDate: string;
  endDate: string;
}

export const EMPTY_INVITE_FILTERS: InviteFilterValues = {
  uhidNo: '',
  billNo: '',
  patientName: '',
  surveyName: '',
  startDate: '',
  endDate: '',
};

export const normalizeInviteDayTime = parseDayTimestamp;

export const validateInviteDateRange = validateDateRangeOrder;
