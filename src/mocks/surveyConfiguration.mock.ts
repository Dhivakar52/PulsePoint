export interface SurveyConfigurationRecord {
  id: string;
  surveySparrowId: string;
  surveyName: string;
  surveyShortName: string;
  department: string;
  surveyUrl: string;
  activeStatus: boolean;
  isResponse: boolean;
  isTicket: boolean;
}

export const SURVEY_DEPARTMENT_OPTIONS: readonly string[] = [
  "SRM Global Hospital",
  "SRM GH",
  "Slice Of Life",
  "SRM President Office",
  "SRM AP",
] as const;

export const INITIAL_SURVEY_CONFIGURATIONS: SurveyConfigurationRecord[] = [
  {
    id: "1",
    surveySparrowId: "1000512755",
    surveyName: "Global IPD Chat",
    surveyShortName: "Global IPD Chat",
    department: "SRM Global Hospital",
    surveyUrl: "",
    activeStatus: true,
    isResponse: true,
    isTicket: true,
  },
  {
    id: "2",
    surveySparrowId: "1000507135",
    surveyName: "Global IPD New",
    surveyShortName: "Global IPD New",
    department: "SRM Global Hospital",
    surveyUrl: "",
    activeStatus: false,
    isResponse: false,
    isTicket: true,
  },
  {
    id: "3",
    surveySparrowId: "1000507921",
    surveyName: "Global OPD New",
    surveyShortName: "Global OPD New",
    department: "SRM Global Hospital",
    surveyUrl: "https://sprw.io/stt-LMjbd",
    activeStatus: true,
    isResponse: true,
    isTicket: true,
  },
  {
    id: "4",
    surveySparrowId: "1000510838",
    surveyName: "MHS IPD New",
    surveyShortName: "MHS IPD New",
    department: "SRM GH",
    surveyUrl: "https://sprw.io/stt-NUJuq",
    activeStatus: true,
    isResponse: true,
    isTicket: true,
  },
  {
    id: "5",
    surveySparrowId: "1000510676",
    surveyName: "MHS OPD New",
    surveyShortName: "MHS OPD New",
    department: "SRM GH",
    surveyUrl: "https://sprw.io/stt-olsUJ",
    activeStatus: true,
    isResponse: true,
    isTicket: true,
  },
  {
    id: "6",
    surveySparrowId: "1000494028",
    surveyName: "IN Patient Feedback",
    surveyShortName: "SRMGH-IPD",
    department: "SRM GH",
    surveyUrl: "https://sprw.io/stt-JYDig",
    activeStatus: true,
    isResponse: true,
    isTicket: false,
  },
  {
    id: "7",
    surveySparrowId: "1000000000",
    surveyName: "SRMGH Surgery Patient Survey",
    surveyShortName: "SRMGH_SUR",
    department: "SRM GH",
    surveyUrl: "https://ap.sprw.ai/stt-ilZEG",
    activeStatus: false,
    isResponse: false,
    isTicket: false,
  },
  {
    id: "8",
    surveySparrowId: "1000461196",
    surveyName: "Slice Of Life Experience",
    surveyShortName: "Slice-Exp",
    department: "Slice Of Life",
    surveyUrl: "https://sprw.io/stt-XVjQK",
    activeStatus: true,
    isResponse: true,
    isTicket: false,
  },
  {
    id: "9",
    surveySparrowId: "1000351861",
    surveyName: "Patient Survey",
    surveyShortName: "Global-PS",
    department: "SRM Global Hospital",
    surveyUrl: "",
    activeStatus: false,
    isResponse: false,
    isTicket: false,
  },
  {
    id: "10",
    surveySparrowId: "1000357145",
    surveyName: "Counter Billing",
    surveyShortName: "Global-CB",
    department: "SRM Global Hospital",
    surveyUrl: "",
    activeStatus: false,
    isResponse: false,
    isTicket: false,
  },
];

export const filterSurveyConfigurationRecords = (
  records: readonly SurveyConfigurationRecord[],
  searchQuery: string
): SurveyConfigurationRecord[] => {
  const query = searchQuery.trim().toLowerCase();
  if (!query) return [...records];

  return records.filter(
    (record) =>
      record.surveySparrowId.toLowerCase().includes(query) ||
      record.surveyName.toLowerCase().includes(query) ||
      record.surveyShortName.toLowerCase().includes(query) ||
      record.department.toLowerCase().includes(query) ||
      record.surveyUrl.toLowerCase().includes(query)
  );
};
