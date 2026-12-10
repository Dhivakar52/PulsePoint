import React, { useCallback, useMemo, useState } from "react";
import type { ColumnDef, VisibilityState } from "@tanstack/react-table";
import { Search } from "lucide-react";
import { DataTable } from "@/common/Datatable";
import { Pagination } from "@/common/Pagination";
import { TableToolbarActions } from "@/common/TableToolbarActions";
import { toast } from "@/components/ui/sonner";
import { useDebouncedSearch } from "@/hooks/useDebouncedSearch";
import { exportToCsv, parseDayTimestamp } from "@/lib/utils";
import {
  SEARCH_PATIENT_RECORDS,
  filterSearchPatientRecords,
  type SearchPatientRecord,
} from "@/mocks/searchPatient.mock";

const SEARCH_PATIENT_PAGE_SIZES = [5, 10, 20, 30];

const SearchPatientTable: React.FC = () => {
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});

  const resetPage = useCallback(() => setCurrentPage(1), []);
  const debouncedSearch = useDebouncedSearch(search, resetPage, 150);

  const filteredRecords = useMemo(
    () => filterSearchPatientRecords(SEARCH_PATIENT_RECORDS, debouncedSearch),
    [debouncedSearch]
  );

  const totalRecords = filteredRecords.length;
  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const paginatedRecords = useMemo(() => {
    const startIndex = (safeCurrentPage - 1) * pageSize;
    return filteredRecords.slice(startIndex, startIndex + pageSize);
  }, [filteredRecords, safeCurrentPage, pageSize]);

  const handleExport = () => {
    const exportData = filteredRecords.map((r) => ({
      "S.No": r.sNo,
      "UHID No": r.uhidNo,
      "Bill No": r.billNo,
      "Bill Date": r.billDate,
      "Patient Name": r.patientName,
      Age: r.age,
      "Father Name": r.fatherName,
      "Contact No": r.contactNo,
      "Alternate Contact": r.alternateContact,
      "Email ID": r.emailId,
      "Recent Visit": r.recentVisit,
    }));
    exportToCsv(exportData, "search-patients.csv");
    toast.success("Patient records exported to CSV successfully.");
  };

  const columns = useMemo<ColumnDef<SearchPatientRecord>[]>(
    () => [
      {
        accessorKey: "sNo",
        header: "S.No",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-700">
            {row.original.sNo}
          </span>
        ),
      },
      {
        accessorKey: "uhidNo",
        header: "UHID No",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-700 whitespace-nowrap">
            {row.original.uhidNo}
          </span>
        ),
      },
      {
        accessorKey: "billNo",
        header: "Bill No",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-600 whitespace-nowrap">
            {row.original.billNo}
          </span>
        ),
      },
      {
        accessorKey: "billDate",
        header: "Bill Date",
        sortingFn: (rowA, rowB) => {
          const a = parseDayTimestamp(rowA.original.billDate) ?? 0;
          const b = parseDayTimestamp(rowB.original.billDate) ?? 0;
          return a - b;
        },
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-600 whitespace-nowrap">
            {row.original.billDate}
          </span>
        ),
      },
      {
        accessorKey: "patientName",
        header: "Patient Name",
        cell: ({ row }) => (
          <span className="text-xs font-medium text-slate-800 whitespace-nowrap">
            {row.original.patientName}
          </span>
        ),
      },
      {
        accessorKey: "age",
        header: "Age",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-700 whitespace-nowrap">
            {row.original.age}
          </span>
        ),
      },
      {
        accessorKey: "fatherName",
        header: "Father Name",
        cell: ({ row }) => (
          <span className="text-xs text-slate-700 whitespace-nowrap">
            {row.original.fatherName}
          </span>
        ),
      },
      {
        accessorKey: "contactNo",
        header: "Contact No",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-700 whitespace-nowrap">
            {row.original.contactNo}
          </span>
        ),
      },
      {
        accessorKey: "alternateContact",
        header: "Alternate Contact",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-600 whitespace-nowrap">
            {row.original.alternateContact}
          </span>
        ),
      },
      {
        accessorKey: "emailId",
        header: "Email ID",
        cell: ({ row }) => (
          <span className="text-xs text-slate-700 whitespace-nowrap">
            {row.original.emailId}
          </span>
        ),
      },
      {
        accessorKey: "recentVisit",
        header: "Recent Visit",
        sortingFn: (rowA, rowB) => {
          const a = parseDayTimestamp(rowA.original.recentVisit) ?? 0;
          const b = parseDayTimestamp(rowB.original.recentVisit) ?? 0;
          return a - b;
        },
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-600 whitespace-nowrap">
            {row.original.recentVisit}
          </span>
        ),
      },
    ],
    []
  );

  return (
    <section className="card bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
      {/* Top Header matching My Request reference layout */}
      <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100/60 shadow-xs">
            <Search className="w-5 h-5 text-blue-600" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
              Search Patient
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Search and review patient visit and contact records
            </p>
          </div>
        </div>

        <TableToolbarActions
          columns={columns}
          columnVisibility={columnVisibility}
          onColumnVisibilityChange={setColumnVisibility}
          searchValue={search}
          onSearchChange={setSearch}
          searchDelay={0}
          searchPlaceholder="Search UHID / Bill No / Patient / Contact / Email"
          searchAllowClear
          showFilterAction={false}
          onExport={handleExport}
          exportTitle="Export Search Patient CSV"
          onPrint={() => window.print()}
        />
      </div>

      <DataTable
        columns={columns}
        data={paginatedRecords}
        columnVisibility={columnVisibility}
        onColumnVisibilityChange={setColumnVisibility}
        stickyColumns={false}
        emptyMessage={
          debouncedSearch
            ? "No matching records found"
            : "No patient records found."
        }
        tableClassName="tbl"
        headerClassName="bg-[#0B132B]"
        headCellClassName="text-xs font-semibold text-white tracking-normal py-3.5 px-4"
        cellClassName="py-3.5 px-4 text-xs border-b border-slate-100"
        rowClassName="hover:bg-slate-50/80 transition"
      />

      {totalRecords > 0 && (
        <div className="p-4 border-t border-slate-100">
          <Pagination
            currentPage={safeCurrentPage}
            pageSize={pageSize}
            totalRecords={totalRecords}
            onPageChange={setCurrentPage}
            onPageSizeChange={(newSize) => {
              setPageSize(newSize);
              setCurrentPage(1);
            }}
            pageSizeOptions={SEARCH_PATIENT_PAGE_SIZES}
          />
        </div>
      )}
    </section>
  );
};

export default SearchPatientTable;
