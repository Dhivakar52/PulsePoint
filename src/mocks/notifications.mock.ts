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

export const MOCK_NOTIFICATIONS: SystemNotification[] = [
  {
    id: "notif-1",
    type: "Overdue Alert",
    title: "Approval Request Overdue",
    message: "Approval request NOM-00123 (Expense Request - Phase 1) submitted by Demo User is now overdue. Target SLA deadline was 23-10-2026.",
    time: "10 minutes ago",
    read: false,
    requestId: "NOM-00123",
  },
  {
    id: "notif-2",
    type: "Overdue Alert",
    title: "SLA Escalation Alert",
    message: "Request NOM-00125 (Process Change - Phase 3) has exceeded its SLA deadline of 24-10-2026. Escalation notice sent to Demo Approver.",
    time: "45 minutes ago",
    read: false,
    requestId: "NOM-00125",
  },
  {
    id: "notif-3",
    type: "Deadline Warning",
    title: "Request Approaching Deadline",
    message: "Request NOM-00128 (Travel Request - Field Assessment) is due within 72 hours. Target sign-off deadline: 28-10-2026.",
    time: "2 hours ago",
    read: false,
    requestId: "NOM-00128",
  },
  {
    id: "notif-4",
    type: "Overdue Alert",
    title: "Approval Overdue",
    message: "Request NOM-00131 (Expense Request - Phase 9) for Demo User passed its deadline of 25-10-2026 without final approval.",
    time: "3 hours ago",
    read: true,
    requestId: "NOM-00131",
  },
  {
    id: "notif-5",
    type: "Clarification Response",
    title: "Requester Responded to Clarification",
    message: "Demo User responded to clarification request on NOM-00125 and uploaded updated project justification documents.",
    time: "5 hours ago",
    read: true,
    requestId: "NOM-00125",
  },
  {
    id: "notif-6",
    type: "Clarification Requested",
    title: "Clarification Requested",
    message: 'Demo Approver requested clarification on NOM-00125: "Please verify tax deductions and attach itemized cost sheet."',
    time: "7 hours ago",
    read: true,
    requestId: "NOM-00125",
  },
  {
    id: "notif-7",
    type: "New Request",
    title: "New Approval Request Submitted",
    message: "Rajesh Kannan submitted new approval request NOM-00132 (Creative Approval - Field Assessment) for Puthiya Thalaimurai.",
    time: "9 hours ago",
    read: true,
    requestId: "NOM-00132",
  },
  {
    id: "notif-8",
    type: "Approval Required",
    title: "Request Pending Approval",
    message: "Request NOM-00135 (Expense Request - Phase 13) from Nandhini Prasad is awaiting your corporate sign-off for SRM Global.",
    time: "12 hours ago",
    read: true,
    requestId: "NOM-00135",
  },
  {
    id: "notif-9",
    type: "Request Reassigned",
    title: "Request Reassigned to Approver",
    message: "Approval request NOM-00127 was reassigned from Karthik Subramanian to Demo Approver for final executive sign-off.",
    time: "1 day ago",
    read: true,
    requestId: "NOM-00127",
  },
  {
    id: "notif-10",
    type: "Approved",
    title: "Approved",
    message: "Your request NOM-00124 (Travel Request - Field Assessment) is Approved by Demo Approver.",
    time: "1 day ago",
    read: true,
    requestId: "NOM-00124",
  },
  {
    id: "notif-11",
    type: "Request Rejected",
    title: "Approval Request Rejected",
    message: "Request NOM-00126 (Creative Approval - Phase 4) submitted by Vikram Seth was rejected by Demo Admin: Exceeds department budget allocation.",
    time: "2 days ago",
    read: true,
    requestId: "NOM-00126",
  },
  {
    id: "notif-12",
    type: "Approved",
    title: "Approved",
    message: "Request NOM-00129 (Process Change - Field Assessment) for Meenakshi Sundaram is Approved at Executive Level.",
    time: "3 days ago",
    read: true,
    requestId: "NOM-00129",
  },
  {
    id: "notif-13",
    type: "New Request",
    title: "New Approval Request Submitted",
    message: "Aditya Roy submitted new approval request NOM-00138 (Academic Mentor - Phase 16) for SRMAP.",
    time: "4 days ago",
    read: true,
    requestId: "NOM-00138",
  },
  {
    id: "notif-14",
    type: "Approved",
    title: "Approved",
    message: "Request NOM-00130 (Innovation - Phase 8) for Vikram Seth is Approved by executive committee.",
    time: "5 days ago",
    read: true,
    requestId: "NOM-00130",
  },
];
