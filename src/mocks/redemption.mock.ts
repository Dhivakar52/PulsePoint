import { parseDayTimestamp, validateDateRangeOrder } from '@/lib/utils';

export type RedemptionSurveyOption = string;

export type RedemptionStatus = string;

export interface RedemptionRecord {
  sNo: number;
  uhidNo: string;
  billNo: string;
  patientName: string;
  surveyName: RedemptionSurveyOption;
  redemption: RedemptionStatus;
  redemptionDate: string;
  redemptionBy: string;
  patientRedemptionId?: number;
  patientQrCodeId?: number;
  couponCode?: string;
  redeemAmount?: number;
}

export interface RedemptionFilterValues {
  uhidNo: string;
  billNo: string;
  patientName: string;
  surveyName: string;
  startDate: string;
  endDate: string;
}

export const EMPTY_REDEMPTION_FILTERS: RedemptionFilterValues = {
  uhidNo: '',
  billNo: '',
  patientName: '',
  surveyName: '',
  startDate: '',
  endDate: '',
};

export const normalizeRedemptionDayTime = parseDayTimestamp;

export const validateRedemptionDateRange = validateDateRangeOrder;
