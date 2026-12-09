import { parseDayTimestamp, validateDateRangeOrder } from '@/lib/utils';

export type RedemptionSurveyOption = 'MHS OPD New' | 'MHS IPD New';

export const REDEMPTION_SURVEY_OPTIONS: readonly RedemptionSurveyOption[] = [
  'MHS OPD New',
  'MHS IPD New',
] as const;

export type RedemptionStatus = 'Redeemed' | 'Pending';

export interface RedemptionRecord {
  sNo: number;
  uhidNo: string;
  billNo: string;
  patientName: string;
  surveyName: RedemptionSurveyOption;
  redemption: RedemptionStatus;
  redemptionDate: string;
  redemptionBy: string;
}

export const REDEMPTION_RECORDS: RedemptionRecord[] = [
  {
    sNo: 1,
    uhidNo: '4410201',
    billNo: 'IPB2638101',
    patientName: 'ARUNACHALAM S',
    surveyName: 'MHS OPD New',
    redemption: 'Redeemed',
    redemptionDate: '09-12-2026',
    redemptionBy: 'PRIYA R',
  },
  {
    sNo: 2,
    uhidNo: '4410202',
    billNo: 'CS26526102',
    patientName: 'BHAVANI K',
    surveyName: 'MHS IPD New',
    redemption: 'Pending',
    redemptionDate: '',
    redemptionBy: '',
  },
  {
    sNo: 3,
    uhidNo: '4410203',
    billNo: 'IPB2638103',
    patientName: 'CHANDRASEKAR M',
    surveyName: 'MHS OPD New',
    redemption: 'Redeemed',
    redemptionDate: '09-12-2026',
    redemptionBy: 'KARTHIK S',
  },
  {
    sNo: 4,
    uhidNo: '4410204',
    billNo: 'IPB2638104',
    patientName: 'DEEPALAKSHMI V',
    surveyName: 'MHS OPD New',
    redemption: 'Redeemed',
    redemptionDate: '09-12-2026',
    redemptionBy: 'DIVYA M',
  },
  {
    sNo: 5,
    uhidNo: '4410205',
    billNo: 'CS26526105',
    patientName: 'ELANGOVAN T',
    surveyName: 'MHS IPD New',
    redemption: 'Pending',
    redemptionDate: '',
    redemptionBy: '',
  },
  {
    sNo: 6,
    uhidNo: '4410206',
    billNo: 'IPB2638106',
    patientName: 'FATHIMA BEEVI',
    surveyName: 'MHS OPD New',
    redemption: 'Redeemed',
    redemptionDate: '08-12-2026',
    redemptionBy: 'PRIYA R',
  },
  {
    sNo: 7,
    uhidNo: '4410207',
    billNo: 'IPB2638107',
    patientName: 'GANESH BABU R',
    surveyName: 'MHS IPD New',
    redemption: 'Redeemed',
    redemptionDate: '08-12-2026',
    redemptionBy: 'ARUN K',
  },
  {
    sNo: 8,
    uhidNo: '4410208',
    billNo: 'CS26526108',
    patientName: 'HEMALATHA N',
    surveyName: 'MHS OPD New',
    redemption: 'Pending',
    redemptionDate: '',
    redemptionBy: '',
  },
  {
    sNo: 9,
    uhidNo: '4410209',
    billNo: 'IPB2638109',
    patientName: 'ILANGO P',
    surveyName: 'MHS OPD New',
    redemption: 'Redeemed',
    redemptionDate: '08-12-2026',
    redemptionBy: 'MEENA V',
  },
  {
    sNo: 10,
    uhidNo: '4410210',
    billNo: 'IPB2638110',
    patientName: 'JANAKI RAMAN',
    surveyName: 'MHS IPD New',
    redemption: 'Redeemed',
    redemptionDate: '07-12-2026',
    redemptionBy: 'KARTHIK S',
  },
  {
    sNo: 11,
    uhidNo: '4410211',
    billNo: 'CS26526111',
    patientName: 'KALAISELVI D',
    surveyName: 'MHS OPD New',
    redemption: 'Pending',
    redemptionDate: '',
    redemptionBy: '',
  },
  {
    sNo: 12,
    uhidNo: '4410212',
    billNo: 'IPB2638112',
    patientName: 'LOGANATHAN B',
    surveyName: 'MHS IPD New',
    redemption: 'Redeemed',
    redemptionDate: '07-12-2026',
    redemptionBy: 'DIVYA M',
  },
  {
    sNo: 13,
    uhidNo: '4410213',
    billNo: 'IPB2638113',
    patientName: 'MAHALAKSHMI G',
    surveyName: 'MHS OPD New',
    redemption: 'Redeemed',
    redemptionDate: '07-12-2026',
    redemptionBy: 'PRIYA R',
  },
  {
    sNo: 14,
    uhidNo: '4410214',
    billNo: 'CS26526114',
    patientName: 'NATARAJAN K',
    surveyName: 'MHS OPD New',
    redemption: 'Pending',
    redemptionDate: '',
    redemptionBy: '',
  },
  {
    sNo: 15,
    uhidNo: '4410215',
    billNo: 'IPB2638115',
    patientName: 'OVIYA S',
    surveyName: 'MHS IPD New',
    redemption: 'Redeemed',
    redemptionDate: '06-12-2026',
    redemptionBy: 'ARUN K',
  },
  {
    sNo: 16,
    uhidNo: '4410216',
    billNo: 'IPB2638116',
    patientName: 'PANDIAN M',
    surveyName: 'MHS OPD New',
    redemption: 'Redeemed',
    redemptionDate: '06-12-2026',
    redemptionBy: 'MEENA V',
  },
  {
    sNo: 17,
    uhidNo: '4410217',
    billNo: 'CS26526117',
    patientName: 'RADHIKA P',
    surveyName: 'MHS IPD New',
    redemption: 'Pending',
    redemptionDate: '',
    redemptionBy: '',
  },
  {
    sNo: 18,
    uhidNo: '4410218',
    billNo: 'IPB2638118',
    patientName: 'SARAVANAN R',
    surveyName: 'MHS OPD New',
    redemption: 'Redeemed',
    redemptionDate: '05-12-2026',
    redemptionBy: 'KARTHIK S',
  },
  {
    sNo: 19,
    uhidNo: '4410219',
    billNo: 'IPB2638119',
    patientName: 'TAMILSELVI V',
    surveyName: 'MHS OPD New',
    redemption: 'Redeemed',
    redemptionDate: '05-12-2026',
    redemptionBy: 'DIVYA M',
  },
  {
    sNo: 20,
    uhidNo: '4410220',
    billNo: 'CS26526120',
    patientName: 'UDHAYAKUMAR N',
    surveyName: 'MHS IPD New',
    redemption: 'Pending',
    redemptionDate: '',
    redemptionBy: '',
  },
  {
    sNo: 21,
    uhidNo: '4410221',
    billNo: 'IPB2638121',
    patientName: 'VASANTHI T',
    surveyName: 'MHS OPD New',
    redemption: 'Redeemed',
    redemptionDate: '05-12-2026',
    redemptionBy: 'PRIYA R',
  },
  {
    sNo: 22,
    uhidNo: '4410222',
    billNo: 'IPB2638122',
    patientName: 'YOGESHWARAN L',
    surveyName: 'MHS IPD New',
    redemption: 'Redeemed',
    redemptionDate: '04-12-2026',
    redemptionBy: 'ARUN K',
  },
  {
    sNo: 23,
    uhidNo: '4410223',
    billNo: 'CS26526123',
    patientName: 'ZAHIRA BEGUM',
    surveyName: 'MHS OPD New',
    redemption: 'Pending',
    redemptionDate: '',
    redemptionBy: '',
  },
  {
    sNo: 24,
    uhidNo: '4410224',
    billNo: 'IPB2638124',
    patientName: 'ANANDHI K',
    surveyName: 'MHS OPD New',
    redemption: 'Redeemed',
    redemptionDate: '04-12-2026',
    redemptionBy: 'MEENA V',
  },
  {
    sNo: 25,
    uhidNo: '4410225',
    billNo: 'IPB2638125',
    patientName: 'BALAJI S',
    surveyName: 'MHS IPD New',
    redemption: 'Redeemed',
    redemptionDate: '04-12-2026',
    redemptionBy: 'KARTHIK S',
  },
  {
    sNo: 26,
    uhidNo: '4410226',
    billNo: 'CS26526126',
    patientName: 'CHITRA DEVI',
    surveyName: 'MHS OPD New',
    redemption: 'Pending',
    redemptionDate: '',
    redemptionBy: '',
  },
  {
    sNo: 27,
    uhidNo: '4410227',
    billNo: 'IPB2638127',
    patientName: 'DHINESH KUMAR',
    surveyName: 'MHS IPD New',
    redemption: 'Redeemed',
    redemptionDate: '03-12-2026',
    redemptionBy: 'DIVYA M',
  },
  {
    sNo: 28,
    uhidNo: '4410228',
    billNo: 'IPB2638128',
    patientName: 'EASWARI M',
    surveyName: 'MHS OPD New',
    redemption: 'Redeemed',
    redemptionDate: '03-12-2026',
    redemptionBy: 'PRIYA R',
  },
  {
    sNo: 29,
    uhidNo: '4410229',
    billNo: 'CS26526129',
    patientName: 'GOWTHAM RAJ',
    surveyName: 'MHS IPD New',
    redemption: 'Pending',
    redemptionDate: '',
    redemptionBy: '',
  },
  {
    sNo: 30,
    uhidNo: '4410230',
    billNo: 'IPB2638130',
    patientName: 'HARISHMA R',
    surveyName: 'MHS OPD New',
    redemption: 'Redeemed',
    redemptionDate: '02-12-2026',
    redemptionBy: 'ARUN K',
  },
];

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

export const filterRedemptionRecords = (
  records: readonly RedemptionRecord[],
  searchQuery: string,
  filters: RedemptionFilterValues
): RedemptionRecord[] => {
  const query = searchQuery.trim().toLowerCase();
  const uhidQuery = filters.uhidNo.trim().toLowerCase();
  const billQuery = filters.billNo.trim().toLowerCase();
  const patientQuery = filters.patientName.trim().toLowerCase();
  const surveyQuery = filters.surveyName.trim();
  const startTime = filters.startDate
    ? normalizeRedemptionDayTime(filters.startDate)
    : null;
  const endTime = filters.endDate
    ? normalizeRedemptionDayTime(filters.endDate)
    : null;

  return records.filter((record) => {
    if (query) {
      const matchesSearch =
        record.uhidNo.toLowerCase().includes(query) ||
        record.billNo.toLowerCase().includes(query) ||
        record.patientName.toLowerCase().includes(query) ||
        record.surveyName.toLowerCase().includes(query) ||
        record.redemption.toLowerCase().includes(query) ||
        record.redemptionBy.toLowerCase().includes(query);
      if (!matchesSearch) return false;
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

    if (startTime !== null || endTime !== null) {
      if (!record.redemptionDate.trim()) return false;
      const recordTime = normalizeRedemptionDayTime(record.redemptionDate);
      if (recordTime === null) return false;
      if (startTime !== null && recordTime < startTime) return false;
      if (endTime !== null && recordTime > endTime) return false;
    }

    return true;
  });
};
