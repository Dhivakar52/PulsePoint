export interface SurveyConfigurationRecord {
  id: string;
  surveyId?: number;
  tenantId?: number;
  surveySparrowId: string;
  surveyName: string;
  surveyShortName: string;
  department: string;
  surveyUrl: string;
  activeStatus: boolean;
  isResponse: boolean;
  isTicket: boolean;
}
