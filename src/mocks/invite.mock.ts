import { parseDayTimestamp, validateDateRangeOrder } from '@/lib/utils';

export type SurveyNameOption = 'MHS OPD New' | 'MHS IPD New';

export const SURVEY_NAME_OPTIONS: readonly SurveyNameOption[] = [
  'MHS OPD New',
  'MHS IPD New',
] as const;

export interface InviteRecord {
  sNo: number;
  inviteId: string;
  uhidNo: string;
  patientName: string;
  billNo: string;
  surveyName: SurveyNameOption;
  firstInviteSentOn: string;
  secondInviteSentOn: string;
  thirdInviteSentOn: string;
}

export const INVITE_RECORDS: InviteRecord[] = [
  // Original 10 records (preserved exactly as specified)
  {
    sNo: 1,
    inviteId: '418101',
    uhidNo: '4355966',
    patientName: 'SELVI',
    billNo: 'IPB2637663',
    surveyName: 'MHS OPD New',
    firstInviteSentOn: '09-12-2026',
    secondInviteSentOn: '',
    thirdInviteSentOn: '',
  },
  {
    sNo: 2,
    inviteId: '418100',
    uhidNo: '3034995',
    patientName: 'SASIKUMAR',
    billNo: 'IPB2637659',
    surveyName: 'MHS OPD New',
    firstInviteSentOn: '09-12-2026',
    secondInviteSentOn: '',
    thirdInviteSentOn: '',
  },
  {
    sNo: 3,
    inviteId: '418099',
    uhidNo: '4243897',
    patientName: 'SANGEETHA C',
    billNo: 'IPB2637665',
    surveyName: 'MHS IPD New',
    firstInviteSentOn: '09-12-2026',
    secondInviteSentOn: '',
    thirdInviteSentOn: '',
  },
  {
    sNo: 4,
    inviteId: '418098',
    uhidNo: '4386461',
    patientName: 'MAGESHWARI',
    billNo: 'IPB2637661',
    surveyName: 'MHS OPD New',
    firstInviteSentOn: '09-12-2026',
    secondInviteSentOn: '',
    thirdInviteSentOn: '',
  },
  {
    sNo: 5,
    inviteId: '418097',
    uhidNo: '3765051',
    patientName: 'AMUDHA GURURAJ',
    billNo: 'IPB2637664',
    surveyName: 'MHS IPD New',
    firstInviteSentOn: '09-12-2026',
    secondInviteSentOn: '',
    thirdInviteSentOn: '',
  },
  {
    sNo: 6,
    inviteId: '418096',
    uhidNo: '4099437',
    patientName: 'THANGAMANI B',
    billNo: 'IPB2637660',
    surveyName: 'MHS OPD New',
    firstInviteSentOn: '09-12-2026',
    secondInviteSentOn: '',
    thirdInviteSentOn: '',
  },
  {
    sNo: 7,
    inviteId: '418095',
    uhidNo: '4372713',
    patientName: 'MOHAMED ISHAQ K',
    billNo: 'IPB2637662',
    surveyName: 'MHS OPD New',
    firstInviteSentOn: '09-12-2026',
    secondInviteSentOn: '',
    thirdInviteSentOn: '',
  },
  {
    sNo: 8,
    inviteId: '418094',
    uhidNo: '4387696',
    patientName: 'B O SARANYA',
    billNo: 'IPB2637658',
    surveyName: 'MHS OPD New',
    firstInviteSentOn: '09-12-2026',
    secondInviteSentOn: '',
    thirdInviteSentOn: '',
  },
  {
    sNo: 9,
    inviteId: '418093',
    uhidNo: '4310484',
    patientName: 'SHANTHI',
    billNo: '',
    surveyName: 'MHS OPD New',
    firstInviteSentOn: '09-12-2026',
    secondInviteSentOn: '',
    thirdInviteSentOn: '',
  },
  {
    sNo: 10,
    inviteId: '418092',
    uhidNo: '4362190',
    patientName: 'SANGEETHA',
    billNo: 'CS26525690',
    surveyName: 'MHS OPD New',
    firstInviteSentOn: '09-12-2026',
    secondInviteSentOn: '',
    thirdInviteSentOn: '',
  },

  // Additional 20 fictional patient records
  {
    sNo: 11,
    inviteId: '418091',
    uhidNo: '4391201',
    patientName: 'RAMESH KUMAR',
    billNo: 'IPB2637657',
    surveyName: 'MHS OPD New',
    firstInviteSentOn: '08-12-2026',
    secondInviteSentOn: '',
    thirdInviteSentOn: '',
  },
  {
    sNo: 12,
    inviteId: '418090',
    uhidNo: '4391202',
    patientName: 'KAVITHA S',
    billNo: 'IPB2637656',
    surveyName: 'MHS IPD New',
    firstInviteSentOn: '08-12-2026',
    secondInviteSentOn: '',
    thirdInviteSentOn: '',
  },
  {
    sNo: 13,
    inviteId: '418089',
    uhidNo: '4391203',
    patientName: 'BALAMURUGAN V',
    billNo: 'CS26525691',
    surveyName: 'MHS OPD New',
    firstInviteSentOn: '08-12-2026',
    secondInviteSentOn: '',
    thirdInviteSentOn: '',
  },
  {
    sNo: 14,
    inviteId: '418088',
    uhidNo: '4391204',
    patientName: 'PRIYADHARSHINI R',
    billNo: 'IPB2637655',
    surveyName: 'MHS IPD New',
    firstInviteSentOn: '07-12-2026',
    secondInviteSentOn: '',
    thirdInviteSentOn: '',
  },
  {
    sNo: 15,
    inviteId: '418087',
    uhidNo: '4391205',
    patientName: 'MURUGANANDAM P',
    billNo: 'IPB2637654',
    surveyName: 'MHS OPD New',
    firstInviteSentOn: '07-12-2026',
    secondInviteSentOn: '',
    thirdInviteSentOn: '',
  },
  {
    sNo: 16,
    inviteId: '418086',
    uhidNo: '4391206',
    patientName: 'DEVI LAKSHMI',
    billNo: 'IPB2637653',
    surveyName: 'MHS OPD New',
    firstInviteSentOn: '07-12-2026',
    secondInviteSentOn: '',
    thirdInviteSentOn: '',
  },
  {
    sNo: 17,
    inviteId: '418085',
    uhidNo: '4391207',
    patientName: 'SUNDARAM M',
    billNo: 'CS26525692',
    surveyName: 'MHS IPD New',
    firstInviteSentOn: '06-12-2026',
    secondInviteSentOn: '',
    thirdInviteSentOn: '',
  },
  {
    sNo: 18,
    inviteId: '418084',
    uhidNo: '4391208',
    patientName: 'REVATHI N',
    billNo: 'IPB2637652',
    surveyName: 'MHS OPD New',
    firstInviteSentOn: '06-12-2026',
    secondInviteSentOn: '',
    thirdInviteSentOn: '',
  },
  {
    sNo: 19,
    inviteId: '418083',
    uhidNo: '4391209',
    patientName: 'ARAVINDAN T',
    billNo: 'IPB2637651',
    surveyName: 'MHS IPD New',
    firstInviteSentOn: '06-12-2026',
    secondInviteSentOn: '',
    thirdInviteSentOn: '',
  },
  {
    sNo: 20,
    inviteId: '418082',
    uhidNo: '4391210',
    patientName: 'MEENAKSHI S',
    billNo: 'IPB2637650',
    surveyName: 'MHS OPD New',
    firstInviteSentOn: '05-12-2026',
    secondInviteSentOn: '',
    thirdInviteSentOn: '',
  },
  {
    sNo: 21,
    inviteId: '418081',
    uhidNo: '4391211',
    patientName: 'SENTHIL NATHAN',
    billNo: 'IPB2637649',
    surveyName: 'MHS OPD New',
    firstInviteSentOn: '05-12-2026',
    secondInviteSentOn: '',
    thirdInviteSentOn: '',
  },
  {
    sNo: 22,
    inviteId: '418080',
    uhidNo: '4391212',
    patientName: 'GAYATHRI B',
    billNo: 'CS26525693',
    surveyName: 'MHS IPD New',
    firstInviteSentOn: '05-12-2026',
    secondInviteSentOn: '',
    thirdInviteSentOn: '',
  },
  {
    sNo: 23,
    inviteId: '418079',
    uhidNo: '4391213',
    patientName: 'KARTHIKEYAN D',
    billNo: 'IPB2637648',
    surveyName: 'MHS OPD New',
    firstInviteSentOn: '04-12-2026',
    secondInviteSentOn: '',
    thirdInviteSentOn: '',
  },
  {
    sNo: 24,
    inviteId: '418078',
    uhidNo: '4391214',
    patientName: 'ANITHA G',
    billNo: 'IPB2637647',
    surveyName: 'MHS IPD New',
    firstInviteSentOn: '04-12-2026',
    secondInviteSentOn: '',
    thirdInviteSentOn: '',
  },
  {
    sNo: 25,
    inviteId: '418077',
    uhidNo: '4391215',
    patientName: 'PRAKASH RAJ',
    billNo: 'IPB2637646',
    surveyName: 'MHS OPD New',
    firstInviteSentOn: '04-12-2026',
    secondInviteSentOn: '',
    thirdInviteSentOn: '',
  },
  {
    sNo: 26,
    inviteId: '418076',
    uhidNo: '4391216',
    patientName: 'NITHYA K',
    billNo: 'IPB2637645',
    surveyName: 'MHS OPD New',
    firstInviteSentOn: '03-12-2026',
    secondInviteSentOn: '',
    thirdInviteSentOn: '',
  },
  {
    sNo: 27,
    inviteId: '418075',
    uhidNo: '4391217',
    patientName: 'VENKATESH R',
    billNo: 'CS26525694',
    surveyName: 'MHS IPD New',
    firstInviteSentOn: '03-12-2026',
    secondInviteSentOn: '',
    thirdInviteSentOn: '',
  },
  {
    sNo: 28,
    inviteId: '418074',
    uhidNo: '4391218',
    patientName: 'KALPANA M',
    billNo: 'IPB2637644',
    surveyName: 'MHS OPD New',
    firstInviteSentOn: '03-12-2026',
    secondInviteSentOn: '',
    thirdInviteSentOn: '',
  },
  {
    sNo: 29,
    inviteId: '418073',
    uhidNo: '4391219',
    patientName: 'SUBRAMANIAN V',
    billNo: 'IPB2637643',
    surveyName: 'MHS IPD New',
    firstInviteSentOn: '02-12-2026',
    secondInviteSentOn: '',
    thirdInviteSentOn: '',
  },
  {
    sNo: 30,
    inviteId: '418072',
    uhidNo: '4391220',
    patientName: 'PADMAVATHI S',
    billNo: 'IPB2637642',
    surveyName: 'MHS OPD New',
    firstInviteSentOn: '02-12-2026',
    secondInviteSentOn: '',
    thirdInviteSentOn: '',
  },
];

export interface InviteFilterValues {
  uhidNo: string;
  billNo: string;
  patientName: string;
  surveyName: string;
  startDate: string;
  endDate: string;
}

export const EMPTY_INVITE_FILTERS: InviteFilterValues = {
  uhidNo: '',
  billNo: '',
  patientName: '',
  surveyName: '',
  startDate: '',
  endDate: '',
};

export const normalizeInviteDayTime = parseDayTimestamp;

export const validateInviteDateRange = validateDateRangeOrder;

export const filterInviteRecords = (
  records: readonly InviteRecord[],
  searchQuery: string,
  filters: InviteFilterValues
): InviteRecord[] => {
  const query = searchQuery.trim().toLowerCase();
  const uhidQuery = filters.uhidNo.trim().toLowerCase();
  const billQuery = filters.billNo.trim().toLowerCase();
  const patientQuery = filters.patientName.trim().toLowerCase();
  const surveyQuery = filters.surveyName.trim();
  const startTime = filters.startDate
    ? normalizeInviteDayTime(filters.startDate)
    : null;
  const endTime = filters.endDate
    ? normalizeInviteDayTime(filters.endDate)
    : null;

  return records.filter((record) => {
    if (query) {
      const matchesSearch =
        record.inviteId.toLowerCase().includes(query) ||
        record.uhidNo.toLowerCase().includes(query) ||
        record.patientName.toLowerCase().includes(query) ||
        record.billNo.toLowerCase().includes(query) ||
        record.surveyName.toLowerCase().includes(query);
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
      const recordTime = normalizeInviteDayTime(record.firstInviteSentOn);
      if (recordTime === null) return false;
      if (startTime !== null && recordTime < startTime) return false;
      if (endTime !== null && recordTime > endTime) return false;
    }

    return true;
  });
};
