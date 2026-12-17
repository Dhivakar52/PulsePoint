export interface SystemNotification {
  id?: string;
  title: string;
  message: string;
  time: string;
  type: string;
  read?: boolean;
  requestId?: string;
  requestParticipantRoleId?: number;
  requestParticipantRole?: string;
}
