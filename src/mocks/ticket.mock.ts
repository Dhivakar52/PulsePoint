import { parseDayTimestamp, validateDateRangeOrder } from '@/lib/utils';

export type TicketSurveyNameOption = 'MHS OPD New' | 'MHS IPD New';

export const TICKET_SURVEY_OPTIONS: readonly TicketSurveyNameOption[] = [
  'MHS OPD New',
  'MHS IPD New',
] as const;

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
  statusAfter: TicketStatus;
  tone: 'created' | 'assigned' | 'progress' | 'closed';
}

export interface TicketRecord {
  sNo: number;
  ticketNo: string;
  uhidNo: string;
  globalUhidNo: string;
  billNo: string;
  patientName: string;
  surveyName: TicketSurveyNameOption;
  ticketCategory: string;
  raisedOn: string;
  priority: TicketPriority;
  assignedTo: string;
  deadLine: string;
  npsRating: number;
  response: string;
  status: TicketStatus;
  ticketType?: TicketTypeOption;
  workflowStatus?: TicketWorkflowStatus;
  history?: TicketHistoryEntry[];
}

const RAW_TICKET_RECORDS: TicketRecord[] = [
  {
    sNo: 1,
    ticketNo: 'TKT-2026-2001',
    uhidNo: '4610101',
    globalUhidNo: '4620101',
    billNo: 'IPB2639501',
    patientName: 'ARJUN MENON',
    surveyName: 'MHS OPD New',
    ticketCategory: 'Hygiene/ Cleanliness',
    raisedOn: '09-12-2026',
    priority: 'High',
    assignedTo: 'PRIYA R',
    deadLine: '11-12-2026',
    npsRating: 2,
    response: 'Common area cleaning requested near OPD desk.',
    status: 'Open',
  },
  {
    sNo: 2,
    ticketNo: 'TKT-2026-2002',
    uhidNo: '4610102',
    globalUhidNo: '4620102',
    billNo: 'CS26527502',
    patientName: 'DIVYA BHARATHI',
    surveyName: 'MHS IPD New',
    ticketCategory: 'Billing / Discharge',
    raisedOn: '09-12-2026',
    priority: 'Medium',
    assignedTo: 'KARTHIK S',
    deadLine: '12-12-2026',
    npsRating: 4,
    response: 'Discharge billing summary reviewed with patient.',
    status: 'In Progress',
  },
  {
    sNo: 3,
    ticketNo: 'TKT-2026-2003',
    uhidNo: '4610103',
    globalUhidNo: '4620103',
    billNo: 'IPB2639503',
    patientName: 'KARTHIK RAJA',
    surveyName: 'MHS OPD New',
    ticketCategory: 'Waiting Time',
    raisedOn: '09-12-2026',
    priority: 'High',
    assignedTo: 'DIVYA M',
    deadLine: '10-12-2026',
    npsRating: 1,
    response: 'OPD queue wait exceeded 40 minutes.',
    status: 'Open',
  },
  {
    sNo: 4,
    ticketNo: 'TKT-2026-2004',
    uhidNo: '4610104',
    globalUhidNo: '4620104',
    billNo: 'CS26527504',
    patientName: 'MEENAKSHI S',
    surveyName: 'MHS OPD New',
    ticketCategory: 'Pharmacy',
    raisedOn: '09-12-2026',
    priority: 'Low',
    assignedTo: 'ARUN K',
    deadLine: '13-12-2026',
    npsRating: 6,
    response: 'Additional counter opened during peak hours.',
    status: 'Closed',
  },
  {
    sNo: 5,
    ticketNo: 'TKT-2026-2005',
    uhidNo: '4610105',
    globalUhidNo: '4620105',
    billNo: 'IPB2639505',
    patientName: 'PRABHU DEVA',
    surveyName: 'MHS IPD New',
    ticketCategory: 'Doc Consultation',
    raisedOn: '08-12-2026',
    priority: 'High',
    assignedTo: 'MEENA V',
    deadLine: '10-12-2026',
    npsRating: 3,
    response: 'Follow-up call scheduled with duty doctor.',
    status: 'In Progress',
  },
  {
    sNo: 6,
    ticketNo: 'TKT-2026-2006',
    uhidNo: '4610106',
    globalUhidNo: '4620106',
    billNo: 'CS26527506',
    patientName: 'REVATHI MOHAN',
    surveyName: 'MHS OPD New',
    ticketCategory: 'Diagnostics',
    raisedOn: '08-12-2026',
    priority: 'Medium',
    assignedTo: 'PRIYA R',
    deadLine: '11-12-2026',
    npsRating: 5,
    response: 'Lab report dispatch delay resolved.',
    status: 'Closed',
  },
  {
    sNo: 7,
    ticketNo: 'TKT-2026-2007',
    uhidNo: '4610107',
    globalUhidNo: '4620107',
    billNo: 'IPB2639507',
    patientName: 'SENTHIL MURUGAN',
    surveyName: 'MHS IPD New',
    ticketCategory: 'Nursing Care',
    raisedOn: '08-12-2026',
    priority: 'Medium',
    assignedTo: 'KARTHIK S',
    deadLine: '11-12-2026',
    npsRating: 4,
    response: 'Ward nurse supervisor briefed on night rounds.',
    status: 'In Progress',
  },
  {
    sNo: 8,
    ticketNo: 'TKT-2026-2008',
    uhidNo: '4610108',
    globalUhidNo: '4620108',
    billNo: 'CS26527508',
    patientName: 'KAVITHA BALAJI',
    surveyName: 'MHS OPD New',
    ticketCategory: 'Registration',
    raisedOn: '08-12-2026',
    priority: 'Low',
    assignedTo: 'DIVYA M',
    deadLine: '12-12-2026',
    npsRating: 6,
    response: 'Token kiosk signage improved at entrance.',
    status: 'Closed',
  },
  {
    sNo: 9,
    ticketNo: 'TKT-2026-2009',
    uhidNo: '4610109',
    globalUhidNo: '4620109',
    billNo: 'IPB2639509',
    patientName: 'VIGNESHWARAN D',
    surveyName: 'MHS IPD New',
    ticketCategory: 'Hygiene/ Cleanliness',
    raisedOn: '07-12-2026',
    priority: 'High',
    assignedTo: 'ARUN K',
    deadLine: '09-12-2026',
    npsRating: 1,
    response: 'Room housekeeping inspected and logged.',
    status: 'Open',
  },
  {
    sNo: 10,
    ticketNo: 'TKT-2026-2010',
    uhidNo: '4610110',
    globalUhidNo: '4620110',
    billNo: 'CS26527510',
    patientName: 'ANITHA KUMARI',
    surveyName: 'MHS OPD New',
    ticketCategory: 'Waiting Time',
    raisedOn: '07-12-2026',
    priority: 'Medium',
    assignedTo: 'MEENA V',
    deadLine: '10-12-2026',
    npsRating: 5,
    response: 'Patient updated on revised consultation slot.',
    status: 'In Progress',
  },
  {
    sNo: 11,
    ticketNo: 'TKT-2026-2011',
    uhidNo: '4610111',
    globalUhidNo: '4620111',
    billNo: 'IPB2639511',
    patientName: 'HARISH NARAYAN',
    surveyName: 'MHS IPD New',
    ticketCategory: 'Dietary Services',
    raisedOn: '07-12-2026',
    priority: 'Low',
    assignedTo: 'PRIYA R',
    deadLine: '11-12-2026',
    npsRating: 7,
    response: 'Meal tray timing adjusted per ward schedule.',
    status: 'Closed',
  },
  {
    sNo: 12,
    ticketNo: 'TKT-2026-2012',
    uhidNo: '4610112',
    globalUhidNo: '4620112',
    billNo: 'CS26527512',
    patientName: 'PRIYANKA DEVI',
    surveyName: 'MHS OPD New',
    ticketCategory: 'Pharmacy',
    raisedOn: '06-12-2026',
    priority: 'High',
    assignedTo: 'KARTHIK S',
    deadLine: '08-12-2026',
    npsRating: 2,
    response: 'Out-of-stock item arranged via partner counter.',
    status: 'Closed',
  },
  {
    sNo: 13,
    ticketNo: 'TKT-2026-2013',
    uhidNo: '4610113',
    globalUhidNo: '4620113',
    billNo: 'IPB2639513',
    patientName: 'MANIKANDAN R',
    surveyName: 'MHS IPD New',
    ticketCategory: 'Billing / Discharge',
    raisedOn: '06-12-2026',
    priority: 'High',
    assignedTo: 'DIVYA M',
    deadLine: '09-12-2026',
    npsRating: 3,
    response: 'Insurance pre-authorization query escalated.',
    status: 'Open',
  },
  {
    sNo: 14,
    ticketNo: 'TKT-2026-2014',
    uhidNo: '4610114',
    globalUhidNo: '4620114',
    billNo: 'CS26527514',
    patientName: 'NANDHINI V',
    surveyName: 'MHS OPD New',
    ticketCategory: 'Doc Consultation',
    raisedOn: '06-12-2026',
    priority: 'Medium',
    assignedTo: 'ARUN K',
    deadLine: '10-12-2026',
    npsRating: 5,
    response: 'Callback completed by clinic coordinator.',
    status: 'In Progress',
  },
  {
    sNo: 15,
    ticketNo: 'TKT-2026-2015',
    uhidNo: '4610115',
    globalUhidNo: '4620115',
    billNo: 'IPB2639515',
    patientName: 'GOWTHAM S',
    surveyName: 'MHS IPD New',
    ticketCategory: 'Infrastructure',
    raisedOn: '05-12-2026',
    priority: 'Low',
    assignedTo: 'MEENA V',
    deadLine: '09-12-2026',
    npsRating: 6,
    response: 'AC thermostat calibrated in room 408.',
    status: 'Closed',
  },
  {
    sNo: 16,
    ticketNo: 'TKT-2026-2016',
    uhidNo: '4610116',
    globalUhidNo: '4620116',
    billNo: 'CS26527516',
    patientName: 'KALPANA DEVI',
    surveyName: 'MHS OPD New',
    ticketCategory: 'Diagnostics',
    raisedOn: '05-12-2026',
    priority: 'Medium',
    assignedTo: 'PRIYA R',
    deadLine: '08-12-2026',
    npsRating: 4,
    response: 'Radiology scan appointment rescheduled promptly.',
    status: 'Closed',
  },
  {
    sNo: 17,
    ticketNo: 'TKT-2026-2017',
    uhidNo: '4610117',
    globalUhidNo: '4620117',
    billNo: 'IPB2639517',
    patientName: 'SURESH BABU',
    surveyName: 'MHS IPD New',
    ticketCategory: 'Staff Behavior',
    raisedOn: '05-12-2026',
    priority: 'High',
    assignedTo: 'KARTHIK S',
    deadLine: '07-12-2026',
    npsRating: 1,
    response: 'Front desk supervisor spoke with family member.',
    status: 'Open',
  },
  {
    sNo: 18,
    ticketNo: 'TKT-2026-2018',
    uhidNo: '4610118',
    globalUhidNo: '4620118',
    billNo: 'CS26527518',
    patientName: 'MALATHI K',
    surveyName: 'MHS OPD New',
    ticketCategory: 'Hygiene/ Cleanliness',
    raisedOn: '04-12-2026',
    priority: 'Medium',
    assignedTo: 'DIVYA M',
    deadLine: '07-12-2026',
    npsRating: 4,
    response: 'Restroom checklist audit completed.',
    status: 'In Progress',
  },
  {
    sNo: 19,
    ticketNo: 'TKT-2026-2019',
    uhidNo: '4610119',
    globalUhidNo: '4620119',
    billNo: 'IPB2639519',
    patientName: 'PRAVEEN KUMAR',
    surveyName: 'MHS IPD New',
    ticketCategory: 'Nursing Care',
    raisedOn: '04-12-2026',
    priority: 'Low',
    assignedTo: 'ARUN K',
    deadLine: '08-12-2026',
    npsRating: 7,
    response: 'Shift handover briefing updated.',
    status: 'Closed',
  },
  {
    sNo: 20,
    ticketNo: 'TKT-2026-2020',
    uhidNo: '4610120',
    globalUhidNo: '4620120',
    billNo: 'CS26527520',
    patientName: 'VASUDHA R',
    surveyName: 'MHS OPD New',
    ticketCategory: 'Registration',
    raisedOn: '04-12-2026',
    priority: 'Low',
    assignedTo: 'MEENA V',
    deadLine: '08-12-2026',
    npsRating: 6,
    response: 'Senior citizen priority desk clarified.',
    status: 'Closed',
  },
  {
    sNo: 21,
    ticketNo: 'TKT-2026-2021',
    uhidNo: '4610121',
    globalUhidNo: '4620121',
    billNo: 'IPB2639521',
    patientName: 'DILIP CHANDER',
    surveyName: 'MHS IPD New',
    ticketCategory: 'Billing / Discharge',
    raisedOn: '03-12-2026',
    priority: 'High',
    assignedTo: 'PRIYA R',
    deadLine: '05-12-2026',
    npsRating: 2,
    response: 'Itemized bill clarification provided.',
    status: 'Open',
  },
  {
    sNo: 22,
    ticketNo: 'TKT-2026-2022',
    uhidNo: '4610122',
    globalUhidNo: '4620122',
    billNo: 'CS26527522',
    patientName: 'SUJATHA P',
    surveyName: 'MHS OPD New',
    ticketCategory: 'Waiting Time',
    raisedOn: '03-12-2026',
    priority: 'Medium',
    assignedTo: 'KARTHIK S',
    deadLine: '06-12-2026',
    npsRating: 5,
    response: 'Doctor schedule notification sent earlier.',
    status: 'In Progress',
  },
  {
    sNo: 23,
    ticketNo: 'TKT-2026-2023',
    uhidNo: '4610123',
    globalUhidNo: '4620123',
    billNo: 'IPB2639523',
    patientName: 'ASHWIN RAO',
    surveyName: 'MHS IPD New',
    ticketCategory: 'Infrastructure',
    raisedOn: '03-12-2026',
    priority: 'Low',
    assignedTo: 'DIVYA M',
    deadLine: '07-12-2026',
    npsRating: 8,
    response: 'TV remote replaced in recovery suite.',
    status: 'Closed',
  },
  {
    sNo: 24,
    ticketNo: 'TKT-2026-2024',
    uhidNo: '4610124',
    globalUhidNo: '4620124',
    billNo: 'CS26527524',
    patientName: 'SHALINI M',
    surveyName: 'MHS OPD New',
    ticketCategory: 'Pharmacy',
    raisedOn: '02-12-2026',
    priority: 'Medium',
    assignedTo: 'ARUN K',
    deadLine: '05-12-2026',
    npsRating: 5,
    response: 'Token display volume increased at pharmacy.',
    status: 'Closed',
  },
  {
    sNo: 25,
    ticketNo: 'TKT-2026-2025',
    uhidNo: '4610125',
    globalUhidNo: '4620125',
    billNo: 'IPB2639525',
    patientName: 'RAJKUMAR G',
    surveyName: 'MHS IPD New',
    ticketCategory: 'Doc Consultation',
    raisedOn: '02-12-2026',
    priority: 'High',
    assignedTo: 'MEENA V',
    deadLine: '04-12-2026',
    npsRating: 3,
    response: 'Specialist review note shared with family.',
    status: 'In Progress',
  },
  {
    sNo: 26,
    ticketNo: 'TKT-2026-2026',
    uhidNo: '4610126',
    globalUhidNo: '4620126',
    billNo: 'CS26527526',
    patientName: 'DEEPTHI N',
    surveyName: 'MHS OPD New',
    ticketCategory: 'Diagnostics',
    raisedOn: '02-12-2026',
    priority: 'Low',
    assignedTo: 'PRIYA R',
    deadLine: '06-12-2026',
    npsRating: 7,
    response: 'Sample collection queue feedback acknowledged.',
    status: 'Closed',
  },
  {
    sNo: 27,
    ticketNo: 'TKT-2026-2027',
    uhidNo: '4610127',
    globalUhidNo: '4620127',
    billNo: 'IPB2639527',
    patientName: 'MURALI KRISHNAN',
    surveyName: 'MHS IPD New',
    ticketCategory: 'Dietary Services',
    raisedOn: '01-12-2026',
    priority: 'Medium',
    assignedTo: 'KARTHIK S',
    deadLine: '04-12-2026',
    npsRating: 5,
    response: 'Dietary preferences updated in ward chart.',
    status: 'Closed',
  },
  {
    sNo: 28,
    ticketNo: 'TKT-2026-2028',
    uhidNo: '4610128',
    globalUhidNo: '4620128',
    billNo: 'CS26527528',
    patientName: 'LAKSHMI PRIYA',
    surveyName: 'MHS OPD New',
    ticketCategory: 'Staff Behavior',
    raisedOn: '01-12-2026',
    priority: 'High',
    assignedTo: 'DIVYA M',
    deadLine: '03-12-2026',
    npsRating: 2,
    response: 'Patient relations team followed up by phone.',
    status: 'Open',
  },
  {
    sNo: 29,
    ticketNo: 'TKT-2026-2029',
    uhidNo: '4610129',
    globalUhidNo: '4620129',
    billNo: 'IPB2639529',
    patientName: 'NAVEEN PRASAD',
    surveyName: 'MHS IPD New',
    ticketCategory: 'Hygiene/ Cleanliness',
    raisedOn: '01-12-2026',
    priority: 'Medium',
    assignedTo: 'ARUN K',
    deadLine: '04-12-2026',
    npsRating: 4,
    response: 'Housekeeping supervisor assigned extra check.',
    status: 'In Progress',
  },
  {
    sNo: 30,
    ticketNo: 'TKT-2026-2030',
    uhidNo: '4610130',
    globalUhidNo: '4620130',
    billNo: 'CS26527530',
    patientName: 'VIJAYALAKSHMI B',
    surveyName: 'MHS OPD New',
    ticketCategory: 'Waiting Time',
    raisedOn: '30-11-2026',
    priority: 'Low',
    assignedTo: 'MEENA V',
    deadLine: '03-12-2026',
    npsRating: 6,
    response: 'Clinic slot coordination review completed.',
    status: 'Closed',
  },
];

const getDefaultTicketWorkflowStatus = (
  status: TicketStatus,
  groupIndex: number
): TicketWorkflowStatus => {
  if (status === 'Closed') {
    const closedStatuses: readonly TicketWorkflowStatus[] = [
      'Completed',
      'Closed',
    ];
    return closedStatuses[groupIndex % closedStatuses.length];
  }
  if (status === 'In Progress') {
    const progressStatuses: readonly TicketWorkflowStatus[] = [
      'In Progress',
      'Delayed',
    ];
    return progressStatuses[groupIndex % progressStatuses.length];
  }
  const openStatuses: readonly TicketWorkflowStatus[] = [
    'Assigned',
    'Re-Opened',
    'Re-Assign',
  ];
  return openStatuses[groupIndex % openStatuses.length];
};

export const TICKET_RECORDS: TicketRecord[] = (() => {
  const statusGroupCounts: Record<string, number> = {};

  return RAW_TICKET_RECORDS.map((record) => {
    const ticketType: TicketTypeOption =
      record.ticketType ?? (record.sNo <= 15 ? 'My Tickets' : 'Other Tickets');
    const counterKey = `${ticketType}:${record.status}`;
    const groupIndex = statusGroupCounts[counterKey] ?? 0;
    statusGroupCounts[counterKey] = groupIndex + 1;

    return {
      ...record,
      ticketType,
      workflowStatus:
        record.workflowStatus ??
        getDefaultTicketWorkflowStatus(record.status, groupIndex),
    };
  });
})();

export interface TicketFilterValues {
  ticketNo: string;
  uhidNo: string;
  billNo: string;
  patientName: string;
  surveyName: string;
  ticketType?: TicketTypeOption | '';
  ticketStatuses?: string[];
  startDate: string;
  endDate: string;
}

export const EMPTY_TICKET_FILTERS: TicketFilterValues = {
  ticketNo: '',
  uhidNo: '',
  billNo: '',
  patientName: '',
  surveyName: '',
  ticketType: '',
  ticketStatuses: [],
  startDate: '',
  endDate: '',
};

export const normalizeTicketDayTime = parseDayTimestamp;

export const validateTicketDateRange = validateDateRangeOrder;

export const filterTicketRecords = (
  records: readonly TicketRecord[],
  searchQuery: string,
  filters: TicketFilterValues
): TicketRecord[] => {
  const query = searchQuery.trim().toLowerCase();
  const ticketQuery = filters.ticketNo.trim().toLowerCase();
  const uhidQuery = filters.uhidNo.trim().toLowerCase();
  const billQuery = filters.billNo.trim().toLowerCase();
  const patientQuery = filters.patientName.trim().toLowerCase();
  const surveyQuery = filters.surveyName.trim();
  const ticketTypeQuery = filters.ticketType ?? '';
  const ticketStatuses = filters.ticketStatuses ?? [];
  const startTime = filters.startDate
    ? normalizeTicketDayTime(filters.startDate)
    : null;
  const endTime = filters.endDate
    ? normalizeTicketDayTime(filters.endDate)
    : null;

  return records.filter((record) => {
    if (query) {
      const matchesSearch =
        record.ticketNo.toLowerCase().includes(query) ||
        record.uhidNo.toLowerCase().includes(query) ||
        record.globalUhidNo.toLowerCase().includes(query) ||
        record.billNo.toLowerCase().includes(query) ||
        record.patientName.toLowerCase().includes(query) ||
        record.surveyName.toLowerCase().includes(query) ||
        record.ticketCategory.toLowerCase().includes(query) ||
        record.assignedTo.toLowerCase().includes(query) ||
        record.status.toLowerCase().includes(query);
      if (!matchesSearch) return false;
    }

    if (ticketQuery && !record.ticketNo.toLowerCase().includes(ticketQuery)) {
      return false;
    }

    if (uhidQuery && !record.uhidNo.toLowerCase().includes(uhidQuery)) {
      return false;
    }

    if (billQuery && !record.billNo.toLowerCase().includes(billQuery)) {
      return false;
    }

    if (
      patientQuery &&
      !record.patientName.toLowerCase().includes(patientQuery)
    ) {
      return false;
    }

    if (surveyQuery && record.surveyName !== surveyQuery) {
      return false;
    }

    if (ticketTypeQuery && record.ticketType !== ticketTypeQuery) {
      return false;
    }

    if (ticketStatuses.length > 0) {
      if (
        !record.workflowStatus ||
        !ticketStatuses.includes(record.workflowStatus)
      ) {
        return false;
      }
    }

    if (startTime !== null || endTime !== null) {
      const recordTime = normalizeTicketDayTime(record.raisedOn);
      if (recordTime === null) return false;
      if (startTime !== null && recordTime < startTime) return false;
      if (endTime !== null && recordTime > endTime) return false;
    }

    return true;
  });
};

const toCategoryId = (name: string): string =>
  name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const BASE_TICKET_CATEGORIES: readonly TicketCategoryConfig[] = [
  {
    id: 'appointment-booking',
    name: 'Appointment Booking',
    showEmail: false,
    emailRequired: false,
  },
  {
    id: 'billing-insurance',
    name: 'Billing & Insurance',
    showEmail: true,
    emailRequired: false,
  },
  {
    id: 'medication-errors',
    name: 'Medication Errors',
    showEmail: true,
    emailRequired: false,
  },
  {
    id: 'communication-issues',
    name: 'Communication Issues',
    showEmail: true,
    emailRequired: false,
  },
];

export const TICKET_CATEGORY_MASTER: TicketCategoryConfig[] = (() => {
  const seen = new Set<string>(BASE_TICKET_CATEGORIES.map((c) => c.name.toLowerCase()));
  const merged: TicketCategoryConfig[] = [...BASE_TICKET_CATEGORIES];

  TICKET_RECORDS.forEach((record) => {
    const name = record.ticketCategory.trim();
    const key = name.toLowerCase();
    if (name && !seen.has(key)) {
      seen.add(key);
      merged.push({
        id: toCategoryId(name),
        name,
        showEmail: true,
        emailRequired: false,
      });
    }
  });

  return merged;
})();

export const DEFAULT_TICKET_ASSIGNEES: string[] = Array.from(
  new Set(TICKET_RECORDS.map((r) => r.assignedTo.trim()).filter(Boolean))
);

export const getTicketHistory = (record: TicketRecord): TicketHistoryEntry[] => {
  if (record.history && record.history.length > 0) {
    return record.history;
  }

  const entries: TicketHistoryEntry[] = [
    {
      id: `${record.ticketNo}-raised`,
      title: 'Ticket Raised',
      description: `${record.ticketCategory} ticket created for ${record.patientName} from ${record.surveyName} (NPS Rating: ${record.npsRating}, Priority: ${record.priority}).`,
      actor: 'Feedback System',
      timestamp: record.raisedOn,
      statusAfter: 'Open',
      tone: 'created',
    },
    {
      id: `${record.ticketNo}-assigned`,
      title: `Assigned to ${record.assignedTo}`,
      description: `Ticket routed to ${record.assignedTo} with SLA deadline ${record.deadLine}.`,
      actor: 'Survey Coordinator',
      timestamp: record.raisedOn,
      statusAfter: 'Open',
      tone: 'assigned',
    },
  ];

  if (record.status === 'In Progress' || record.status === 'Closed') {
    entries.push({
      id: `${record.ticketNo}-progress`,
      title: 'Action Initiated (In Progress)',
      description: record.response || 'Coordinator started follow-up action.',
      actor: record.assignedTo,
      timestamp: record.raisedOn,
      statusAfter: 'In Progress',
      tone: 'progress',
    });
  }

  if (record.status === 'Closed') {
    entries.push({
      id: `${record.ticketNo}-closed`,
      title: 'Ticket Closed',
      description: `Verified resolution and closed ticket. Notes: ${record.response}`,
      actor: record.assignedTo,
      timestamp: record.deadLine,
      statusAfter: 'Closed',
      tone: 'closed',
    });
  }

  return entries;
};
