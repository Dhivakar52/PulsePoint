export type NominationType = 'Travel Expenses' | 'Project' | string;
export type NominationStatus =
  | 'Pending'
  | 'In Review'
  | 'Under Review'
  | 'Approved'
  | 'Rejected'
  | 'Withdrawn'
  | 'Under Modification'
  | 'Clarification Required'
  | 'Re-assigned'
  | 'Pending Approval'
  | 'PENDING APPROVAL'
  | 'MODIFICATION REQUIRED'
  | 'CLARIFICATION REQUIRED'
  | 'APPROVED'
  | 'REJECTED'
  | 'WITHDRAWN';

export interface SupportingDocument {
  id?: string;
  fileNameGUID?: string;
  name: string;
  size: number;
  type?: string;
  uploadedAt?: string;
  dataUrl?: string;
  url?: string;
  path?: string;
  rawFile?: File;
  downloadUrl?: string;
  requestId?: number;
}

export interface ReassignmentRecord {
  previousOwner: string;
  newOwner: string;
  reassignmentReason: string;
  reassignedBy: string;
  timestamp: string;
}

export interface TravelDetails {
  purpose: string;
  destination: string;
  departureDate: string;
  returnDate: string;
  travelMode: string;
  estimatedCost: string;
  justification?: string;
}

export interface ProjectDetails {
  projectName: string;
  domain: string;
  projectRole: string;
  duration: string;
  teamSize?: string;
  impact: string;
  keyDeliverables?: string;
}

export interface TimelineEvent {
  action: string;
  by: string;
  at: string | number;
  note?: string;
  status?: string;
  actionTypeId?: number;
  requestLogId?: number;
  attachments?: SupportingDocument[];
  files?: SupportingDocument[];
}

export interface ClarificationRecord {
  by: string;
  text: string;
  at: string | number;
  email?: string;
  answeredAt?: number | null;
  revision?: number;
  comments?: string;
  files?: SupportingDocument[];
  attachments?: SupportingDocument[];
}

export interface DecisionRecord {
  type: 'Approved' | 'Rejected';
  by: string;
  email?: string;
  at: string | number;
  reason: string;
  approvalRef?: string;
  revision?: number;
  files?: SupportingDocument[] | Array<{ name: string; size: number; type?: string; dataUrl?: string }>;
  attachments?: SupportingDocument[];
}

export interface ReassignmentItem {
  at: string | number;
  oldNumber?: string;
  newNumber?: string;
  assignedById?: number;
  fromName: string;
  fromEmail?: string;
  assignedToId?: number;
  toName: string;
  toEmail?: string;
  toGroup?: string;
  reason: string;
  deadline?: string;
  files?: SupportingDocument[];
  attachments?: SupportingDocument[];
}

export interface RequestComment {
  id: string;
  requestId: string;
  authorName: string;
  authorEmail: string;
  authorRole?: string;
  participantRoleId?: number | null;
  participantRole?: string;
  isCcUser?: boolean;
  commentedBy?: number;
  createdBy?: number;
  text: string;
  createdAt: string | number;
  updatedAt?: string | number;
  parentId?: string | null;
  replies?: RequestComment[];
  version?: number;
  versionNo?: string;
}

export interface NominationVersion {
  version: number;
  submittedAt: string | number;
  submittedDate?: string;
  submittedBy?: string;
  title?: string;
  details?: string;
  description?: string;
  promisedDeliverable?: string;
  expectedDeliverable?: string;
  reason?: string;
  businessCase?: string;
  category?: string;
  type?: string;
  amount: number | string;
  amountBudgeted?: number | string;
  budgetAllocated?: number | string;
  budgeted?: string;
  isBudgeted?: string;
  budgetSegment?: string;
  extraReason?: string;
  reasonForExtraExpense?: string;
  attachments?: SupportingDocument[];
  timeline?: TimelineEvent[];
  comments?: RequestComment[];
  status?: NominationStatus;
  deadline?: string;
  approverName?: string;
  approverEmail?: string;
  requesterName?: string;
  requesterEmail?: string;
  department?: string;
  entity?: string;
  clarification?: ClarificationRecord;
  decision?: DecisionRecord;
  approvalRef?: string;
  withdrawReason?: string;
  reassignments?: ReassignmentItem[];
  reassignCount?: number;
  modificationNote?: string;
}

export interface Nomination {
  id: string;
  nominee?: string;
  entity?: string;
  category: string;
  status: NominationStatus;
  progress?: string;
  title?: string;
  department?: string;
  nominationType?: NominationType;
  submittedDate?: string;
  submittedAt?: string | number;
  assignedEmployee?: string;
  mobileNumber?: string;
  nomineeEmail?: string;
  managerEmail?: string;
  referrals?: string[];
  supportingDocuments?: SupportingDocument[];
  description?: string;
  travelDetails?: TravelDetails;
  projectDetails?: ProjectDetails;
  reassignmentHistory?: ReassignmentRecord[];
  originalSubmitter?: string;
  submittedBy?: string;
  number?: string;
  type?: string;
  amount?: number | string;
  deadline?: string;
  budgetAllocated?: number | string;
  amountBudgeted?: number | string;
  allocatedAmount?: number | string;
  expectedAmount?: number | string;
  isBudgeted?: string;
  budgeted?: string;
  budgetedID?: number;
  budgetSegment?: string;
  extraReason?: string;
  reasonForExtraExpense?: string;
  approverName?: string;
  approverEmail?: string;
  requesterName?: string;
  requesterDesignation?: string;
  requesterEmail?: string;
  createdAt?: string | number;
  updatedAt?: string | number;
  approverOrg?: string;
  approverDesignation?: string;
  primaryApproverName?: string;
  primaryApproverEmail?: string;
  primaryApproverOrg?: string;
  primaryApproverDesignation?: string;
  secondaryApproverName?: string;
  secondaryApproverEmail?: string;
  secondaryApproverOrg?: string;
  secondaryApproverDesignation?: string;
  version?: number;
  versionNo?: string;
  details?: string;
  promisedDeliverable?: string;
  expectedDeliverable?: string;
  reason?: string;
  timeline?: TimelineEvent[];
  clarification?: ClarificationRecord;
  clarifications?: ClarificationRecord[];
  decision?: DecisionRecord;
  approvalRef?: string;
  withdrawReason?: string;
  reassignments?: ReassignmentItem[];
  attachments?: SupportingDocument[];
  statusAttachments?: SupportingDocument[];
  clarificationAttachments?: SupportingDocument[];
  reassignmentAttachments?: SupportingDocument[];
  vertical?: string;
  ccEmail?: string;
  ccUserIds?: number[];
  reassignCount?: number;
  modificationCount?: number;
  nonAction?: boolean;
  baseNumber?: string;
  businessCase?: string;
  comments?: RequestComment[];
  versions?: NominationVersion[];

  // API response fields
  RequestID?: number;
  RequestNo?: string;
  RequestParticipantRoleID?: number | null;
  RequestParticipantRole?: string | null;
  RequestCategoryID?: number;
  RequestCategory?: string;
  RequestStatus?: string;
  StatusID?: number;
  StatusByID?: number;
  StatusBy?: string;
  StatusReason?: string;
  StatusAt?: string;
  SubmissionDate?: string;
  DeadlineDate?: string;
  DeadlineStatus?: string;
  TenantID?: number;
  AssignedTo?: string;
  AssignedToID?: number;
  AssignedToEmail?: string;
  NoofPrimaryReassigned?: number;
  NoofReassigned?: number;
  NoofModified?: number;
  BudgetValue?: string;
  TotalCount?: number;
  StatusAttachments?: unknown;
  ClarificationAttachments?: unknown;
  ReassignmentAttachments?: unknown;
  SupportingDocuments?: unknown;
}

export type { Nomination as default };
