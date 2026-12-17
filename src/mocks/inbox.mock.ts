export interface InboxRecord {
  sNo: number;
  ticketNo: string;
  message: string;
  notificationContent: string;
  notificationId?: number;
  notificationAt?: string;
  isRead?: boolean;
  patientSurveyId?: number;
  patientTicketId?: number;
}
