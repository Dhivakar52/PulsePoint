import SearchPatientTable from '@/components/SearchPatient/SearchPatientTable';

export default function SearchPatientPage() {
  return (
    <div className="p-3.5 sm:p-5 md:p-6">
      <div className="space-y-5">
        <SearchPatientTable />
      </div>
    </div>
  );
}
