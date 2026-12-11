import { parseDayTimestamp, validateDateRangeOrder } from '@/lib/utils';
import {
  TICKET_WORKFLOW_STATUS_OPTIONS,
  type TicketWorkflowStatus,
} from '@/mocks/ticket.mock';

export const SURVEY_RESPONSE_NAME_OPTIONS = [
  'MHS OPD New',
  'MHS IPD New',
  'SRM Hospital Experience',
  'Global OPD New',
] as const;

export const SURVEY_RESPONSE_COMPLETION_OPTIONS = [
  'FULLY-COMPLETED',
  'PARTIALLY - COMPLETED',
] as const;

export const SURVEY_RESPONSE_STATUS_OPTIONS = ['New', 'Opened'] as const;

export const SURVEY_RESPONSE_TICKET_STATUS_OPTIONS =
  TICKET_WORKFLOW_STATUS_OPTIONS;

export type SurveyResponseCompletionStatus =
  (typeof SURVEY_RESPONSE_COMPLETION_OPTIONS)[number];
export type SurveyResponseWorkflowStatus =
  (typeof SURVEY_RESPONSE_STATUS_OPTIONS)[number];
export type SurveyResponseTicketStatus = TicketWorkflowStatus;

export interface SurveyQuestionAnswer {
  number: number;
  question: string;
  answer: string;
}

export interface SurveyResponseRecord {
  sNo: number;
  surveyName: string;
  startTime: string;
  submittedTime: string;
  completedTime: string;
  npsRating: string;
  l1Reason: string;
  l2Reason: string;
  uhidNo: string;
  globalUhidNo: string;
  patientName: string;
  department: string;
  phoneNumber: string;
  billNo: string;
  surveyStatus: SurveyResponseCompletionStatus;
  inviteId: string;
  qrLocation: string;
  caution: boolean;
  csatAverage: string;
  status: SurveyResponseWorkflowStatus;
  ticketStatus?: SurveyResponseTicketStatus;
  na: string;
  verbatim: string;
  ageGender?: string;
  doctor?: string;
  invoiceType?: string;
  invoiceDate?: string;
  email?: string;
  visitType?: string;
  questions?: SurveyQuestionAnswer[];
}

export const SURVEY_RESPONSE_RECORDS: SurveyResponseRecord[] = [
  // Original 10 records from screenshot
  {
    sNo: 1,
    surveyName: 'MHS OPD New',
    startTime: '09-12-2026 17:21',
    submittedTime: '09-12-2026 17:30',
    completedTime: '09-12-2026 05:30',
    npsRating: '1',
    l1Reason: 'Hygiene/ Cleanliness',
    l2Reason: 'Cleanliness - Common Areas',
    uhidNo: '4389506',
    globalUhidNo: '432928',
    patientName: 'SANTOSH R',
    department: 'Medical Gastroenterology',
    phoneNumber: '9626642649',
    billNo: 'CG26284847',
    surveyStatus: 'FULLY-COMPLETED',
    inviteId: '432928',
    qrLocation: '-',
    caution: true,
    csatAverage: '4.50',
    status: 'New',
    ticketStatus: 'Assigned',
    na: '',
    verbatim: '???? ???????????? ??????? ??????? ?...',
    ageGender: '16/Male',
    doctor: 'Dr.Rajesh.N.A',
    invoiceType: 'Pharmacy Billing',
    invoiceDate: '-',
    email: '-',
    visitType: 'New Visit',
    questions: [
      {
        number: 1,
        question: 'Hi, What service have you come to SRM Hospital for?',
        answer: 'Doctor Consultation,Lab/Radiology Tests,Pharmacy,Annual Health Check',
      },
      {
        number: 2,
        question:
          'Based on your recent experience, How likely are you to recommend SRM Medical College Hospital to your friends, family or colleagues? ( 0=????) (10=????)',
        answer: '1',
      },
      {
        number: 3,
        question: 'Please select your reason for scoring us $Question_1004575736',
        answer: 'Hygiene/ Cleanliness',
      },
      {
        number: 4,
        question:
          'What was the key reason within Hygiene/ Cleanliness & Amenities for you to give a score of$Question_1004601362',
        answer: 'Cleanliness - Common areas',
      },
      {
        number: 5,
        question: 'How would you rate the Registration process?',
        answer: '5',
      },
      {
        number: 6,
        question:
          'Post registration, how would you rate the Waiting Period for consulting with a doctor?',
        answer: '3',
      },
      {
        number: 7,
        question: 'How would you rate the Doctor Consultation?',
        answer: '5',
      },
      {
        number: 8,
        question: 'How would you rate the Professional services offered by Nurses ?',
        answer: '4',
      },
      {
        number: 9,
        question: 'Hope the Staff was supportive & well groomed?',
        answer: '4',
      },
      {
        number: 10,
        question:
          'How would you rate the Hospital Infrastructure - Lift, Lobby, Waiting area, etc.',
        answer: '5',
      },
      {
        number: 11,
        question: 'How did you feel about the Hospital Upkeep/ Hygiene & Amenities ?',
        answer: '5',
      },
    ],
  },
  {
    sNo: 2,
    surveyName: 'MHS OPD New',
    startTime: '09-12-2026 17:00',
    submittedTime: '01-01-1900 05:30',
    completedTime: '',
    npsRating: '1',
    l1Reason: '-',
    l2Reason: '-',
    uhidNo: '4389603',
    globalUhidNo: '432786',
    patientName: 'SARMITHA S',
    department: 'Obstetrics',
    phoneNumber: '7397249048',
    billNo: '',
    surveyStatus: 'PARTIALLY - COMPLETED',
    inviteId: '432786',
    qrLocation: '-',
    caution: true,
    csatAverage: '-',
    status: 'New',
    ticketStatus: 'In Progress',
    na: '',
    verbatim: '-',
  },
  {
    sNo: 3,
    surveyName: 'MHS OPD New',
    startTime: '09-12-2026 16:41',
    submittedTime: '01-01-1900 05:30',
    completedTime: '',
    npsRating: '4',
    l1Reason: '-',
    l2Reason: '-',
    uhidNo: '3662161',
    globalUhidNo: '432638',
    patientName: 'MUNIBA PARVEEN',
    department: 'Dermatology',
    phoneNumber: '8043336876',
    billNo: 'CS26525288',
    surveyStatus: 'PARTIALLY - COMPLETED',
    inviteId: '432638',
    qrLocation: '-',
    caution: true,
    csatAverage: '-',
    status: 'New',
    ticketStatus: 'Re-Opened',
    na: '',
    verbatim: '-',
  },
  {
    sNo: 4,
    surveyName: 'MHS OPD New',
    startTime: '09-12-2026 16:33',
    submittedTime: '01-01-1900 05:30',
    completedTime: '',
    npsRating: '10',
    l1Reason: '-',
    l2Reason: '-',
    uhidNo: '4389444',
    globalUhidNo: '432452',
    patientName: 'HARINI C',
    department: 'General Medicine',
    phoneNumber: '9787642124',
    billNo: '',
    surveyStatus: 'PARTIALLY - COMPLETED',
    inviteId: '432452',
    qrLocation: '-',
    caution: false,
    csatAverage: '-',
    status: 'New',
    na: '',
    verbatim: '-',
  },
  {
    sNo: 5,
    surveyName: 'MHS OPD New',
    startTime: '09-12-2026 16:15',
    submittedTime: '01-01-1900 05:30',
    completedTime: '',
    npsRating: '10',
    l1Reason: '-',
    l2Reason: '-',
    uhidNo: '3905105',
    globalUhidNo: '432345',
    patientName: 'DHANALAKSHMI',
    department: 'Emergency Medicine',
    phoneNumber: '8608663125',
    billNo: 'CS26525180',
    surveyStatus: 'PARTIALLY - COMPLETED',
    inviteId: '432345',
    qrLocation: '-',
    caution: false,
    csatAverage: '-',
    status: 'New',
    na: '',
    verbatim: '-',
  },
  {
    sNo: 6,
    surveyName: 'MHS OPD New',
    startTime: '09-12-2026 16:03',
    submittedTime: '01-01-1900 05:30',
    completedTime: '',
    npsRating: '4',
    l1Reason: 'Doc Consultation',
    l2Reason: '-',
    uhidNo: '3316044',
    globalUhidNo: '434039',
    patientName: 'PURUSHOTHAMAN',
    department: 'General Surgery',
    phoneNumber: '8667407393',
    billNo: 'IPB2637635',
    surveyStatus: 'PARTIALLY - COMPLETED',
    inviteId: '434039',
    qrLocation: '-',
    caution: true,
    csatAverage: '-',
    status: 'New',
    ticketStatus: 'Delayed',
    na: '',
    verbatim: '-',
  },
  {
    sNo: 7,
    surveyName: 'SRM Hospital Experience',
    startTime: '09-12-2026 15:31',
    submittedTime: '01-01-1900 05:30',
    completedTime: '',
    npsRating: '-',
    l1Reason: '-',
    l2Reason: '-',
    uhidNo: '3960179',
    globalUhidNo: '312052',
    patientName: 'SARANYA',
    department: 'Gynaecology',
    phoneNumber: '8025541901',
    billNo: 'CS26093646',
    surveyStatus: 'PARTIALLY - COMPLETED',
    inviteId: '312052',
    qrLocation: '-',
    caution: false,
    csatAverage: '-',
    status: 'New',
    na: '',
    verbatim: '-',
  },
  {
    sNo: 8,
    surveyName: 'MHS OPD New',
    startTime: '09-12-2026 15:20',
    submittedTime: '01-01-1900 05:30',
    completedTime: '',
    npsRating: '-',
    l1Reason: '-',
    l2Reason: '-',
    uhidNo: '4375309',
    globalUhidNo: '432241',
    patientName: 'SANGEETHA',
    department: 'General Medicine',
    phoneNumber: '7358744697',
    billNo: 'CS26525093',
    surveyStatus: 'PARTIALLY - COMPLETED',
    inviteId: '432241',
    qrLocation: '-',
    caution: false,
    csatAverage: '-',
    status: 'New',
    na: '',
    verbatim: '-',
  },
  {
    sNo: 9,
    surveyName: 'Global OPD New',
    startTime: '09-12-2026 15:13',
    submittedTime: '01-01-1900 05:30',
    completedTime: '',
    npsRating: '1',
    l1Reason: '-',
    l2Reason: '-',
    uhidNo: '2023161013',
    globalUhidNo: '2023161013',
    patientName: 'LATHA SENTHIL',
    department: 'Orthopedics',
    phoneNumber: '9081110340',
    billNo: '',
    surveyStatus: 'PARTIALLY - COMPLETED',
    inviteId: '2023161013',
    qrLocation: '-',
    caution: true,
    csatAverage: '-',
    status: 'Opened',
    ticketStatus: 'Re-Assign',
    na: '',
    verbatim: '-',
  },
  {
    sNo: 10,
    surveyName: 'Global OPD New',
    startTime: '09-12-2026 15:13',
    submittedTime: '01-01-1900 05:30',
    completedTime: '',
    npsRating: '7',
    l1Reason: '-',
    l2Reason: '-',
    uhidNo: '2023150846',
    globalUhidNo: '2023150846',
    patientName: 'VALLI',
    department: 'General Medicine',
    phoneNumber: '7708837190',
    billNo: '',
    surveyStatus: 'PARTIALLY - COMPLETED',
    inviteId: '2023150846',
    qrLocation: '-',
    caution: false,
    csatAverage: '-',
    status: 'New',
    na: '',
    verbatim: '-',
  },

  // Additional 20 fictional survey response records
  {
    sNo: 11,
    surveyName: 'MHS OPD New',
    startTime: '08-12-2026 16:45',
    submittedTime: '08-12-2026 16:52',
    completedTime: '08-12-2026 16:52',
    npsRating: '9',
    l1Reason: '-',
    l2Reason: '-',
    uhidNo: '4390101',
    globalUhidNo: '431980',
    patientName: 'RAMESH KUMAR',
    department: 'Cardiology',
    phoneNumber: '9840112233',
    billNo: 'CS26525011',
    surveyStatus: 'FULLY-COMPLETED',
    inviteId: '431980',
    qrLocation: 'OPD Lobby',
    caution: false,
    csatAverage: '4.80',
    status: 'Opened',
    ticketStatus: 'Assigned',
    na: '',
    verbatim: 'Prompt consultation and courteous nursing team.',
  },
  {
    sNo: 12,
    surveyName: 'MHS IPD New',
    startTime: '08-12-2026 15:10',
    submittedTime: '08-12-2026 15:19',
    completedTime: '08-12-2026 15:19',
    npsRating: '3',
    l1Reason: 'Billing / Discharge',
    l2Reason: 'Discharge Delay',
    uhidNo: '4390102',
    globalUhidNo: '431975',
    patientName: 'KAVITHA S',
    department: 'General Medicine',
    phoneNumber: '9840223344',
    billNo: 'IPB2637620',
    surveyStatus: 'FULLY-COMPLETED',
    inviteId: '431975',
    qrLocation: '-',
    caution: true,
    csatAverage: '2.60',
    status: 'New',
    ticketStatus: 'Completed',
    na: '',
    verbatim: 'Discharge summary took longer than expected.',
  },
  {
    sNo: 13,
    surveyName: 'SRM Hospital Experience',
    startTime: '08-12-2026 12:30',
    submittedTime: '01-01-1900 05:30',
    completedTime: '',
    npsRating: '8',
    l1Reason: '-',
    l2Reason: '-',
    uhidNo: '4390103',
    globalUhidNo: '431960',
    patientName: 'BALAMURUGAN V',
    department: 'Orthopedics',
    phoneNumber: '9840334455',
    billNo: 'CS26525014',
    surveyStatus: 'PARTIALLY - COMPLETED',
    inviteId: '431960',
    qrLocation: '-',
    caution: false,
    csatAverage: '-',
    status: 'New',
    na: '',
    verbatim: '-',
  },
  {
    sNo: 14,
    surveyName: 'MHS IPD New',
    startTime: '07-12-2026 18:05',
    submittedTime: '07-12-2026 18:14',
    completedTime: '07-12-2026 18:14',
    npsRating: '10',
    l1Reason: '-',
    l2Reason: '-',
    uhidNo: '4390104',
    globalUhidNo: '431942',
    patientName: 'PRIYADHARSHINI R',
    department: 'Gynaecology',
    phoneNumber: '9840445566',
    billNo: 'IPB2637612',
    surveyStatus: 'FULLY-COMPLETED',
    inviteId: '431942',
    qrLocation: 'Ward 3B',
    caution: false,
    csatAverage: '5.00',
    status: 'Opened',
    ticketStatus: 'Closed',
    na: '',
    verbatim: 'Very clean rooms and supportive staff.',
  },
  {
    sNo: 15,
    surveyName: 'MHS OPD New',
    startTime: '07-12-2026 14:22',
    submittedTime: '01-01-1900 05:30',
    completedTime: '',
    npsRating: '5',
    l1Reason: 'Waiting Time',
    l2Reason: 'OPD Queue Delay',
    uhidNo: '4390105',
    globalUhidNo: '431930',
    patientName: 'MURUGANANDAM P',
    department: 'Neurology',
    phoneNumber: '9840556677',
    billNo: 'CS26525008',
    surveyStatus: 'PARTIALLY - COMPLETED',
    inviteId: '431930',
    qrLocation: '-',
    caution: true,
    csatAverage: '-',
    status: 'New',
    ticketStatus: 'Closed',
    na: '',
    verbatim: '-',
  },
  {
    sNo: 16,
    surveyName: 'Global OPD New',
    startTime: '07-12-2026 11:40',
    submittedTime: '07-12-2026 11:48',
    completedTime: '07-12-2026 11:48',
    npsRating: '9',
    l1Reason: '-',
    l2Reason: '-',
    uhidNo: '4390106',
    globalUhidNo: '431918',
    patientName: 'DEVI LAKSHMI',
    department: 'Dermatology',
    phoneNumber: '9840667788',
    billNo: '',
    surveyStatus: 'FULLY-COMPLETED',
    inviteId: '431918',
    qrLocation: '-',
    caution: false,
    csatAverage: '4.60',
    status: 'Opened',
    ticketStatus: 'Completed',
    na: '',
    verbatim: 'Doctor explained everything clearly.',
  },
  {
    sNo: 17,
    surveyName: 'MHS IPD New',
    startTime: '06-12-2026 17:15',
    submittedTime: '01-01-1900 05:30',
    completedTime: '',
    npsRating: '-',
    l1Reason: '-',
    l2Reason: '-',
    uhidNo: '4390107',
    globalUhidNo: '431905',
    patientName: 'SUNDARAM M',
    department: 'General Surgery',
    phoneNumber: '9840778899',
    billNo: 'IPB2637604',
    surveyStatus: 'PARTIALLY - COMPLETED',
    inviteId: '431905',
    qrLocation: '-',
    caution: false,
    csatAverage: '-',
    status: 'New',
    na: '',
    verbatim: '-',
  },
  {
    sNo: 18,
    surveyName: 'MHS OPD New',
    startTime: '06-12-2026 13:50',
    submittedTime: '06-12-2026 13:58',
    completedTime: '06-12-2026 13:58',
    npsRating: '2',
    l1Reason: 'Pharmacy',
    l2Reason: 'Counter Wait Time',
    uhidNo: '4390108',
    globalUhidNo: '431892',
    patientName: 'REVATHI N',
    department: 'ENT',
    phoneNumber: '9840889900',
    billNo: 'CS26524995',
    surveyStatus: 'FULLY-COMPLETED',
    inviteId: '431892',
    qrLocation: 'Pharmacy Desk',
    caution: true,
    csatAverage: '2.20',
    status: 'New',
    na: '',
    verbatim: 'Pharmacy counter needs faster billing.',
  },
  {
    sNo: 19,
    surveyName: 'SRM Hospital Experience',
    startTime: '06-12-2026 10:25',
    submittedTime: '01-01-1900 05:30',
    completedTime: '',
    npsRating: '10',
    l1Reason: '-',
    l2Reason: '-',
    uhidNo: '4390109',
    globalUhidNo: '431880',
    patientName: 'ARAVINDAN T',
    department: 'Cardiology',
    phoneNumber: '9841001122',
    billNo: 'CS26524988',
    surveyStatus: 'PARTIALLY - COMPLETED',
    inviteId: '431880',
    qrLocation: '-',
    caution: false,
    csatAverage: '-',
    status: 'New',
    na: '',
    verbatim: '-',
  },
  {
    sNo: 20,
    surveyName: 'MHS OPD New',
    startTime: '05-12-2026 16:08',
    submittedTime: '05-12-2026 16:15',
    completedTime: '05-12-2026 16:15',
    npsRating: '8',
    l1Reason: '-',
    l2Reason: '-',
    uhidNo: '4390110',
    globalUhidNo: '431865',
    patientName: 'MEENAKSHI S',
    department: 'Ophthalmology',
    phoneNumber: '9841112233',
    billNo: '',
    surveyStatus: 'FULLY-COMPLETED',
    inviteId: '431865',
    qrLocation: '-',
    caution: false,
    csatAverage: '4.30',
    status: 'Opened',
    na: '',
    verbatim: 'Good eye checkup experience.',
  },
  {
    sNo: 21,
    surveyName: 'Global OPD New',
    startTime: '05-12-2026 11:55',
    submittedTime: '01-01-1900 05:30',
    completedTime: '',
    npsRating: '6',
    l1Reason: 'Diagnostics',
    l2Reason: 'Lab Report Delay',
    uhidNo: '4390111',
    globalUhidNo: '431850',
    patientName: 'SENTHIL NATHAN',
    department: 'General Medicine',
    phoneNumber: '9841223344',
    billNo: 'CS26524972',
    surveyStatus: 'PARTIALLY - COMPLETED',
    inviteId: '431850',
    qrLocation: '-',
    caution: true,
    csatAverage: '-',
    status: 'New',
    na: '',
    verbatim: '-',
  },
  {
    sNo: 22,
    surveyName: 'MHS IPD New',
    startTime: '05-12-2026 09:40',
    submittedTime: '05-12-2026 09:49',
    completedTime: '05-12-2026 09:49',
    npsRating: '9',
    l1Reason: '-',
    l2Reason: '-',
    uhidNo: '4390112',
    globalUhidNo: '431838',
    patientName: 'GAYATHRI B',
    department: 'Obstetrics',
    phoneNumber: '9841334455',
    billNo: 'IPB2637591',
    surveyStatus: 'FULLY-COMPLETED',
    inviteId: '431838',
    qrLocation: 'Maternity Wing',
    caution: false,
    csatAverage: '4.75',
    status: 'Opened',
    na: '',
    verbatim: 'Attentive nursing care throughout stay.',
  },
  {
    sNo: 23,
    surveyName: 'MHS OPD New',
    startTime: '04-12-2026 17:12',
    submittedTime: '01-01-1900 05:30',
    completedTime: '',
    npsRating: '4',
    l1Reason: 'Doc Consultation',
    l2Reason: 'Short Consultation',
    uhidNo: '4390113',
    globalUhidNo: '431822',
    patientName: 'KARTHIKEYAN D',
    department: 'Urology',
    phoneNumber: '9841445566',
    billNo: 'CS26524961',
    surveyStatus: 'PARTIALLY - COMPLETED',
    inviteId: '431822',
    qrLocation: '-',
    caution: true,
    csatAverage: '-',
    status: 'New',
    na: '',
    verbatim: '-',
  },
  {
    sNo: 24,
    surveyName: 'SRM Hospital Experience',
    startTime: '04-12-2026 14:05',
    submittedTime: '04-12-2026 14:12',
    completedTime: '04-12-2026 14:12',
    npsRating: '10',
    l1Reason: '-',
    l2Reason: '-',
    uhidNo: '4390114',
    globalUhidNo: '431810',
    patientName: 'ANITHA G',
    department: 'Pediatrics',
    phoneNumber: '9841556677',
    billNo: '',
    surveyStatus: 'FULLY-COMPLETED',
    inviteId: '431810',
    qrLocation: '-',
    caution: false,
    csatAverage: '4.90',
    status: 'Opened',
    na: '',
    verbatim: 'Pediatrician was very kind and patient.',
  },
  {
    sNo: 25,
    surveyName: 'MHS OPD New',
    startTime: '04-12-2026 10:30',
    submittedTime: '01-01-1900 05:30',
    completedTime: '',
    npsRating: '-',
    l1Reason: '-',
    l2Reason: '-',
    uhidNo: '4390115',
    globalUhidNo: '431796',
    patientName: 'PRAKASH RAJ',
    department: 'Emergency Medicine',
    phoneNumber: '9841667788',
    billNo: 'CS26524949',
    surveyStatus: 'PARTIALLY - COMPLETED',
    inviteId: '431796',
    qrLocation: '-',
    caution: false,
    csatAverage: '-',
    status: 'New',
    na: '',
    verbatim: '-',
  },
  {
    sNo: 26,
    surveyName: 'MHS IPD New',
    startTime: '03-12-2026 16:20',
    submittedTime: '03-12-2026 16:31',
    completedTime: '03-12-2026 16:31',
    npsRating: '3',
    l1Reason: 'Hygiene/ Cleanliness',
    l2Reason: 'Room Housekeeping',
    uhidNo: '4390116',
    globalUhidNo: '431784',
    patientName: 'NITHYA K',
    department: 'Medical Gastroenterology',
    phoneNumber: '9841778899',
    billNo: 'IPB2637577',
    surveyStatus: 'FULLY-COMPLETED',
    inviteId: '431784',
    qrLocation: '-',
    caution: true,
    csatAverage: '2.80',
    status: 'New',
    na: '',
    verbatim: 'Washroom cleaning frequency should improve.',
  },
  {
    sNo: 27,
    surveyName: 'Global OPD New',
    startTime: '03-12-2026 13:15',
    submittedTime: '01-01-1900 05:30',
    completedTime: '',
    npsRating: '7',
    l1Reason: '-',
    l2Reason: '-',
    uhidNo: '4390117',
    globalUhidNo: '431770',
    patientName: 'VENKATESH R',
    department: 'Orthopedics',
    phoneNumber: '9841889900',
    billNo: 'CS26524933',
    surveyStatus: 'PARTIALLY - COMPLETED',
    inviteId: '431770',
    qrLocation: '-',
    caution: false,
    csatAverage: '-',
    status: 'New',
    na: '',
    verbatim: '-',
  },
  {
    sNo: 28,
    surveyName: 'MHS OPD New',
    startTime: '03-12-2026 09:50',
    submittedTime: '03-12-2026 09:57',
    completedTime: '03-12-2026 09:57',
    npsRating: '10',
    l1Reason: '-',
    l2Reason: '-',
    uhidNo: '4390118',
    globalUhidNo: '431755',
    patientName: 'KALPANA M',
    department: 'General Medicine',
    phoneNumber: '9841990011',
    billNo: '',
    surveyStatus: 'FULLY-COMPLETED',
    inviteId: '431755',
    qrLocation: 'OPD Desk 2',
    caution: false,
    csatAverage: '4.95',
    status: 'Opened',
    na: '',
    verbatim: 'Smooth registration and helpful reception.',
  },
  {
    sNo: 29,
    surveyName: 'MHS IPD New',
    startTime: '02-12-2026 15:40',
    submittedTime: '01-01-1900 05:30',
    completedTime: '',
    npsRating: '8',
    l1Reason: '-',
    l2Reason: '-',
    uhidNo: '4390119',
    globalUhidNo: '431741',
    patientName: 'SUBRAMANIAN V',
    department: 'General Surgery',
    phoneNumber: '9842112233',
    billNo: 'IPB2637560',
    surveyStatus: 'PARTIALLY - COMPLETED',
    inviteId: '431741',
    qrLocation: '-',
    caution: false,
    csatAverage: '-',
    status: 'New',
    na: '',
    verbatim: '-',
  },
  {
    sNo: 30,
    surveyName: 'MHS OPD New',
    startTime: '02-12-2026 11:10',
    submittedTime: '02-12-2026 11:18',
    completedTime: '02-12-2026 11:18',
    npsRating: '2',
    l1Reason: 'Waiting Time',
    l2Reason: 'Registration Delay',
    uhidNo: '4390120',
    globalUhidNo: '431728',
    patientName: 'PADMAVATHI S',
    department: 'Gynaecology',
    phoneNumber: '9842223344',
    billNo: 'CS26524912',
    surveyStatus: 'FULLY-COMPLETED',
    inviteId: '431728',
    qrLocation: '-',
    caution: true,
    csatAverage: '2.50',
    status: 'New',
    na: '',
    verbatim: 'Registration queue moved slowly in the morning.',
  },
];

export interface SurveyResponseFilterValues {
  uhidNo: string;
  billNo: string;
  patientName: string;
  surveyName: string;
  surveyStatus: string;
  status: string;
  ticketStatuses?: string[];
  startDate: string;
  endDate: string;
}

export const EMPTY_SURVEY_RESPONSE_FILTERS: SurveyResponseFilterValues = {
  uhidNo: '',
  billNo: '',
  patientName: '',
  surveyName: '',
  surveyStatus: '',
  status: '',
  ticketStatuses: [],
  startDate: '',
  endDate: '',
};

export const getSurveyResponseQuestions = (
  record: SurveyResponseRecord
): SurveyQuestionAnswer[] => {
  if (record.questions && record.questions.length > 0) {
    return record.questions;
  }

  const questions: SurveyQuestionAnswer[] = [
    {
      number: 1,
      question: 'Hi, What service have you come to SRM Hospital for?',
      answer: record.billNo.startsWith('IPB')
        ? 'Inpatient Admission,Doctor Consultation'
        : 'Doctor Consultation',
    },
    {
      number: 2,
      question:
        'Based on your recent experience, How likely are you to recommend SRM Medical College Hospital to your friends, family or colleagues? ( 0=????) (10=????)',
      answer: record.npsRating || '-',
    },
  ];

  if (record.l1Reason && record.l1Reason !== '-') {
    questions.push({
      number: 3,
      question: 'Please select your reason for scoring us $Question_1004575736',
      answer: record.l1Reason,
    });
  }

  if (record.l2Reason && record.l2Reason !== '-') {
    questions.push({
      number: 4,
      question:
        'What was the key reason within Hygiene/ Cleanliness & Amenities for you to give a score of$Question_1004601362',
      answer: record.l2Reason,
    });
  }

  if (record.surveyStatus === 'FULLY-COMPLETED') {
    const csatVal =
      record.csatAverage && record.csatAverage !== '-'
        ? String(Math.max(1, Math.min(5, Math.round(Number(record.csatAverage)))))
        : '4';
    questions.push(
      {
        number: questions.length + 1,
        question: 'How would you rate the Registration process?',
        answer: csatVal,
      },
      {
        number: questions.length + 2,
        question:
          'Post registration, how would you rate the Waiting Period for consulting with a doctor?',
        answer: csatVal,
      },
      {
        number: questions.length + 3,
        question: 'How would you rate the Doctor Consultation?',
        answer: csatVal,
      },
      {
        number: questions.length + 4,
        question: 'How would you rate the Professional services offered by Nurses ?',
        answer: csatVal,
      },
      {
        number: questions.length + 5,
        question: 'Hope the Staff was supportive & well groomed?',
        answer: csatVal,
      },
      {
        number: questions.length + 6,
        question:
          'How would you rate the Hospital Infrastructure - Lift, Lobby, Waiting area, etc.',
        answer: csatVal,
      },
      {
        number: questions.length + 7,
        question: 'How did you feel about the Hospital Upkeep/ Hygiene & Amenities ?',
        answer: csatVal,
      }
    );
  }

  return questions;
};

export const normalizeSurveyResponseDayTime = parseDayTimestamp;

export const validateSurveyResponseDateRange = validateDateRangeOrder;

export const filterSurveyResponseRecords = (
  records: readonly SurveyResponseRecord[],
  searchQuery: string,
  filters: SurveyResponseFilterValues
): SurveyResponseRecord[] => {
  const query = searchQuery.trim().toLowerCase();
  const uhidQuery = filters.uhidNo.trim().toLowerCase();
  const billQuery = filters.billNo.trim().toLowerCase();
  const patientQuery = filters.patientName.trim().toLowerCase();
  const surveyQuery = filters.surveyName.trim();
  const surveyStatusQuery = filters.surveyStatus.trim();
  const statusQuery = filters.status.trim();
  const ticketStatuses = filters.ticketStatuses ?? [];
  const startTime = filters.startDate
    ? normalizeSurveyResponseDayTime(filters.startDate)
    : null;
  const endTime = filters.endDate
    ? normalizeSurveyResponseDayTime(filters.endDate)
    : null;

  return records.filter((record) => {
    if (query) {
      const matchesSearch =
        record.inviteId.toLowerCase().includes(query) ||
        record.uhidNo.toLowerCase().includes(query) ||
        record.globalUhidNo.toLowerCase().includes(query) ||
        record.patientName.toLowerCase().includes(query) ||
        record.phoneNumber.toLowerCase().includes(query) ||
        record.billNo.toLowerCase().includes(query) ||
        record.department.toLowerCase().includes(query) ||
        record.surveyName.toLowerCase().includes(query) ||
        record.surveyStatus.toLowerCase().includes(query) ||
        record.status.toLowerCase().includes(query);
      if (!matchesSearch) return false;
    }

    if (
      uhidQuery &&
      !record.uhidNo.toLowerCase().includes(uhidQuery) &&
      !record.globalUhidNo.toLowerCase().includes(uhidQuery)
    ) {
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

    if (surveyStatusQuery && record.surveyStatus !== surveyStatusQuery) {
      return false;
    }

    if (statusQuery && record.status !== statusQuery) {
      return false;
    }

    if (ticketStatuses.length > 0) {
      if (!record.ticketStatus || !ticketStatuses.includes(record.ticketStatus)) {
        return false;
      }
    }

    if (startTime !== null || endTime !== null) {
      const recordTime = normalizeSurveyResponseDayTime(record.startTime);
      if (recordTime === null) return false;
      if (startTime !== null && recordTime < startTime) return false;
      if (endTime !== null && recordTime > endTime) return false;
    }

    return true;
  });
};
