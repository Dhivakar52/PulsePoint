export type TicketPriority = 'High' | 'Medium' | 'Low';
export type TicketStatus = 'Open' | 'In Progress' | 'Closed';

export const TICKET_TYPE_OPTIONS = ['My Tickets', 'Other Tickets'] as const;
export type TicketTypeOption = (typeof TICKET_TYPE_OPTIONS)[number];

export const TICKET_WORKFLOW_STATUS_OPTIONS = [
  'Assigned',
  'In Progress',
  'Re-Opened',
  'Completed',
  'Closed',
  'Re-Assign',
  'Delayed',
] as const;
export type TicketWorkflowStatus =
  (typeof TICKET_WORKFLOW_STATUS_OPTIONS)[number];

export const TICKET_PRIORITY_OPTIONS: readonly TicketPriority[] = [
  'High',
  'Medium',
  'Low',
] as const;

export const DEFAULT_TICKET_PRIORITY: TicketPriority = 'Medium';

export interface TicketCategoryConfig {
  id: string;
  name: string;
  showEmail: boolean;
  emailRequired?: boolean;
}

export interface TicketHistoryEntry {
  id: string;
  title: string;
  description: string;
  actor: string;
  timestamp: string;
  statusAfter: string;
  tone: 'created' | 'assigned' | 'progress' | 'closed';
}

export interface TicketRecord {
  sNo: number;
  patientTicketId?: number;
  patientInviteId?: number;
  patientSurveyId?: number;
  surveySparrowId?: number;
  tenantId?: number;
  assignedToId?: number;
  statusId?: number;
  priorityId?: number;
  ticketCategoryId?: number;
  assigneeEmail?: string;
  phoneNumber?: string;
  maxDeadline?: string;
  comments?: string;
  isDelayed?: boolean;
  ticketNo: string;
  uhidNo: string;
  globalUhidNo: string;
  billNo: string;
  patientName: string;
  surveyName: string;
  ticketCategory: string;
  raisedOn: string;
  priority: TicketPriority;
  assignedTo: string;
  deadLine: string;
  npsRating: number | string;
  response: string;
  status: string;
  ticketType?: TicketTypeOption;
  workflowStatus?: TicketWorkflowStatus;
  history?: TicketHistoryEntry[];
}
