export interface SearchPatientRecord {
  sNo: number;
  uhidNo: string;
  billNo: string;
  billDate: string;
  patientName: string;
  age: string | number;
  fatherName: string;
  contactNo: string;
  alternateContact: string;
  emailId: string;
  recentVisit: string;
}

export const filterSearchPatientRecords = (
  records: readonly SearchPatientRecord[],
  searchQuery: string
): SearchPatientRecord[] => {
  const query = searchQuery.trim().toLowerCase();
  if (!query) return [...records];

  return records.filter(
    (record) =>
      record.uhidNo.toLowerCase().includes(query) ||
      record.billNo.toLowerCase().includes(query) ||
      record.patientName.toLowerCase().includes(query) ||
      record.fatherName.toLowerCase().includes(query) ||
      record.contactNo.toLowerCase().includes(query) ||
      record.alternateContact.toLowerCase().includes(query) ||
      record.emailId.toLowerCase().includes(query)
  );
};
