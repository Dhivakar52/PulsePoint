export interface InboxRecord {
  sNo: number;
  ticketNo: string;
  message: string;
  notificationContent: string;
}

export const INBOX_RECORDS: InboxRecord[] = [
  {
    sNo: 1,
    ticketNo: 'TKT-2026-2001',
    message: 'New feedback ticket assigned to your queue',
    notificationContent:
      'Ticket TKT-2026-2001 under Hygiene/ Cleanliness has been raised with High priority and awaits review.',
  },
  {
    sNo: 2,
    ticketNo: 'TKT-2026-2002',
    message: 'Response SLA reminder approaching deadline',
    notificationContent:
      'Ticket TKT-2026-2002 regarding Waiting Time is scheduled for resolution today. Please update status.',
  },
  {
    sNo: 3,
    ticketNo: 'TKT-2026-2003',
    message: 'Survey detractor alert generated',
    notificationContent:
      'Low NPS score recorded for survey MHS OPD New. Follow-up ticket TKT-2026-2003 has been logged.',
  },
  {
    sNo: 4,
    ticketNo: 'TKT-2026-2004',
    message: 'Ticket status changed to In Progress',
    notificationContent:
      'Assigned coordinator has started investigation for ticket TKT-2026-2004 in Pharmacy category.',
  },
  {
    sNo: 5,
    ticketNo: 'TKT-2026-2005',
    message: 'Escalation notice for High priority item',
    notificationContent:
      'Ticket TKT-2026-2005 has remained open past initial triage window and was flagged for supervisor review.',
  },
  {
    sNo: 6,
    ticketNo: 'TKT-2026-2006',
    message: 'Ticket resolved and marked Closed',
    notificationContent:
      'Action notes have been recorded and ticket TKT-2026-2006 for Billing / Discharge has been closed.',
  },
  {
    sNo: 7,
    ticketNo: 'TKT-2026-2007',
    message: 'Department reassignment completed',
    notificationContent:
      'Ticket TKT-2026-2007 was reassigned to Outpatient Services desk for follow-up documentation.',
  },
  {
    sNo: 8,
    ticketNo: 'TKT-2026-2008',
    message: 'New verbatim comment added to ticket',
    notificationContent:
      'Additional feedback notes were attached to ticket TKT-2026-2008 from survey MHS IPD New.',
  },
  {
    sNo: 9,
    ticketNo: 'TKT-2026-2009',
    message: 'Priority updated to Medium',
    notificationContent:
      'Ticket TKT-2026-2009 priority was adjusted to Medium following initial department verification.',
  },
  {
    sNo: 10,
    ticketNo: 'TKT-2026-2010',
    message: 'Daily digest: Open diagnostic feedback item',
    notificationContent:
      'Ticket TKT-2026-2010 in Diagnostics category is currently pending coordinator response.',
  },
  {
    sNo: 11,
    ticketNo: 'TKT-2026-2011',
    message: 'Follow-up verification requested',
    notificationContent:
      'Quality assurance team requested closure summary notes for ticket TKT-2026-2011.',
  },
  {
    sNo: 12,
    ticketNo: 'TKT-2026-2012',
    message: 'New inpatient feedback ticket logged',
    notificationContent:
      'Ticket TKT-2026-2012 from MHS IPD New has been routed to Inpatient Operations.',
  },
  {
    sNo: 13,
    ticketNo: 'TKT-2026-2013',
    message: 'Deadline extended by department lead',
    notificationContent:
      'Target resolution deadline for ticket TKT-2026-2013 has been updated in the tracking log.',
  },
  {
    sNo: 14,
    ticketNo: 'TKT-2026-2014',
    message: 'Service recovery action recorded',
    notificationContent:
      'Coordinator logged service recovery confirmation on ticket TKT-2026-2014.',
  },
  {
    sNo: 15,
    ticketNo: 'TKT-2026-2015',
    message: 'Ticket reopened for additional review',
    notificationContent:
      'Ticket TKT-2026-2015 was reopened after supervisor audit flagged missing follow-up remarks.',
  },
  {
    sNo: 16,
    ticketNo: 'TKT-2026-2016',
    message: 'New appointment scheduling feedback item',
    notificationContent:
      'Ticket TKT-2026-2016 logged under Doc Consultation requires scheduling desk acknowledgment.',
  },
  {
    sNo: 17,
    ticketNo: 'TKT-2026-2017',
    message: 'Comment added by Quality Team',
    notificationContent:
      'Quality Team left internal review notes on ticket TKT-2026-2017 regarding lobby signage.',
  },
  {
    sNo: 18,
    ticketNo: 'TKT-2026-2018',
    message: 'Ticket closed after verification',
    notificationContent:
      'Ticket TKT-2026-2018 has been verified complete and transitioned to Closed status.',
  },
  {
    sNo: 19,
    ticketNo: 'TKT-2026-2019',
    message: 'Pending acknowledgment reminder',
    notificationContent:
      'Ticket TKT-2026-2019 has not yet been acknowledged by the assigned coordinator.',
  },
  {
    sNo: 20,
    ticketNo: 'TKT-2026-2020',
    message: 'Weekly feedback summary update',
    notificationContent:
      'Ticket TKT-2026-2020 has been included in the weekly outpatient service review summary.',
  },
];

export const filterInboxRecords = (
  records: readonly InboxRecord[],
  searchQuery: string
): InboxRecord[] => {
  const query = searchQuery.trim().toLowerCase();
  if (!query) return [...records];

  return records.filter(
    (record) =>
      record.ticketNo.toLowerCase().includes(query) ||
      record.message.toLowerCase().includes(query) ||
      record.notificationContent.toLowerCase().includes(query)
  );
};
