import React, { useCallback, useMemo, useState } from "react";
import type { ColumnDef, VisibilityState } from "@tanstack/react-table";
import { ChevronDown, RotateCcw, Search } from "lucide-react";
import { ActionMenu } from "@/common/ActionMenu";
import { ShowHideColumns } from "@/common/Column";
import { CustomPanel } from "@/common/CustomPanel";
import { DataTable } from "@/common/Datatable";
import { Pagination } from "@/common/Pagination";
import { TableSearch } from "@/common/TableSearch";
import { RecordDetailPanelContent } from "@/components/shared/RecordDetailPanelContent";
import { useDebouncedSearch } from "@/hooks/useDebouncedSearch";
import { useRecordDetailLoader } from "@/hooks/useRecordDetailLoader";
import { fetchSearchPatientRecordById } from "@/lib/recordDetailHelpers";
import { parseDayTimestamp } from "@/lib/utils";
import {
  SEARCH_PATIENT_RECORDS,
  filterSearchPatientRecords,
  type SearchPatientRecord,
} from "@/mocks/searchPatient.mock";
import {
  isValidEmailFormat,
  isValidPhoneNumber,
  sanitizePhoneDigits,
} from "@/pages/auth/Login/authHelpers";

const SEARCH_PATIENT_PAGE_SIZES = [5, 10, 20, 30];

type SearchTypeKey =
  | "MobileNo"
  | "uhidNo"
  | "billNo"
  | "patientName"
  | "fatherName"
  | "contactNo"
  | "emailId";

const SEARCH_TYPE_OPTIONS: readonly { value: SearchTypeKey; label: string }[] = [
  { value: "MobileNo", label: "MobileNo" },
  { value: "uhidNo", label: "UHID No" },
  { value: "billNo", label: "Bill No" },
  { value: "patientName", label: "Patient Name" },
  { value: "fatherName", label: "Father Name" },
  { value: "contactNo", label: "Contact No" },
  { value: "emailId", label: "Email ID" },
];

const VALID_SEARCH_TYPES = new Set<string>(
  SEARCH_TYPE_OPTIONS.map((option) => option.value)
);

interface SearchFormErrors {
  searchType?: string;
  value?: string;
}

const isDigitOnlySearchType = (searchType: SearchTypeKey): boolean =>
  searchType === "MobileNo" || searchType === "contactNo";

const validateSearchInputs = (
  searchType: SearchTypeKey,
  rawValue: string
): SearchFormErrors => {
  const errors: SearchFormErrors = {};

  if (!searchType || !VALID_SEARCH_TYPES.has(searchType)) {
    errors.searchType = "Please select a valid Search Type.";
  }

  const trimmed = rawValue.trim();
  if (!trimmed) {
    errors.value = "Value is required.";
    return errors;
  }

  switch (searchType) {
    case "MobileNo":
      if (!/^\d+$/.test(trimmed)) {
        errors.value = "MobileNo must contain digits only.";
      } else if (!isValidPhoneNumber(trimmed)) {
        errors.value = "Enter a valid 10-digit mobile number.";
      }
      break;
    case "contactNo":
      if (!/^\d+$/.test(trimmed)) {
        errors.value = "Contact No must contain digits only.";
      } else if (!isValidPhoneNumber(trimmed)) {
        errors.value = "Enter a valid 10-digit contact number.";
      }
      break;
    case "emailId":
      if (!isValidEmailFormat(trimmed)) {
        errors.value = "Enter a valid email address.";
      }
      break;
    default:
      break;
  }

  return errors;
};

const filterBySearchType = (
  records: readonly SearchPatientRecord[],
  searchType: SearchTypeKey,
  value: string
): SearchPatientRecord[] => {
  const query = value.trim().toLowerCase();
  if (!query) return [...records];

  return records.filter((record) => {
    switch (searchType) {
      case "MobileNo":
        return (
          record.contactNo.toLowerCase().includes(query) ||
          record.alternateContact.toLowerCase().includes(query)
        );
      case "uhidNo":
        return record.uhidNo.toLowerCase().includes(query);
      case "billNo":
        return record.billNo.toLowerCase().includes(query);
      case "patientName":
        return record.patientName.toLowerCase().includes(query);
      case "fatherName":
        return record.fatherName.toLowerCase().includes(query);
      case "contactNo":
        return record.contactNo.toLowerCase().includes(query);
      case "emailId":
        return record.emailId.toLowerCase().includes(query);
      default:
        return true;
    }
  });
};

const SearchPatientTable: React.FC = () => {
  const [searchType, setSearchType] = useState<SearchTypeKey>("MobileNo");
  const [searchValue, setSearchValue] = useState("");
  const [errors, setErrors] = useState<SearchFormErrors>({});
  const [appliedSearch, setAppliedSearch] = useState<{
    type: SearchTypeKey;
    value: string;
  } | null>(null);

  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});
  const detailLoader = useRecordDetailLoader<SearchPatientRecord, string>(
    fetchSearchPatientRecordById
  );

  const handleViewPatient = useCallback(
    (record: SearchPatientRecord) => {
      detailLoader.openById(record.uhidNo);
    },
    [detailLoader]
  );

  const resetPage = useCallback(() => setCurrentPage(1), []);
  const debouncedSearch = useDebouncedSearch(search, resetPage, 150);

  const handleSearchTypeChange = (nextType: SearchTypeKey) => {
    setSearchType(nextType);
    setErrors({});
  };

  const handleValueChange = (nextRawValue: string) => {
    const nextValue = isDigitOnlySearchType(searchType)
      ? sanitizePhoneDigits(nextRawValue)
      : nextRawValue;

    setSearchValue(nextValue);
    if (errors.value) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next.value;
        return next;
      });
    }
  };

  const handleSearchSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const validationErrors = validateSearchInputs(searchType, searchValue);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setErrors({});
    setAppliedSearch({
      type: searchType,
      value: searchValue.trim(),
    });
    setCurrentPage(1);
  };

  const handleClear = () => {
    setSearchType("MobileNo");
    setSearchValue("");
    setSearch("");
    setErrors({});
    setAppliedSearch(null);
    setCurrentPage(1);
  };

  const filteredRecords = useMemo(() => {
    if (!appliedSearch || !appliedSearch.value.trim()) {
      return [];
    }
    const byType = filterBySearchType(
      SEARCH_PATIENT_RECORDS,
      appliedSearch.type,
      appliedSearch.value
    );
    return filterSearchPatientRecords(byType, debouncedSearch);
  }, [appliedSearch, debouncedSearch]);

  const totalRecords = filteredRecords.length;
  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const paginatedRecords = useMemo(() => {
    const startIndex = (safeCurrentPage - 1) * pageSize;
    return filteredRecords.slice(startIndex, startIndex + pageSize);
  }, [filteredRecords, safeCurrentPage, pageSize]);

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
      {
        id: "action",
        header: "Action",
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => (
          <ActionMenu item={row.original} onView={handleViewPatient} />
        ),
      },
    ],
    [handleViewPatient]
  );

  return (
    <>
      <section className="card bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
      {/* Top Header matching Ticket layout */}
      <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0 xl:shrink-0">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100/60 shadow-xs">
            <Search className="w-5 h-5 text-blue-600" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
              Patient Search
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              View Patient Search
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full min-w-0 xl:w-auto xl:justify-end">
          <ShowHideColumns
            columns={columns}
            columnVisibility={columnVisibility}
            onColumnVisibilityChange={setColumnVisibility}
          />
          <div className="w-full sm:w-60 md:w-64 min-w-0 flex-1 sm:flex-initial">
            <TableSearch
              value={search}
              onChange={setSearch}
              delay={0}
              placeholder="Search UHID / Bill No / Patient / Contact / Email"
              allowClear
            />
          </div>
        </div>
      </div>

      {/* Search Section */}
      <div className="p-4 sm:p-5 border-b border-slate-100">
        <form
          onSubmit={handleSearchSubmit}
          noValidate
          className="flex flex-col sm:flex-row sm:items-start gap-3.5"
        >
          <div className="w-full sm:w-56 md:w-64">
            <label
              htmlFor="search-patient-type"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Search Type <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <select
                id="search-patient-type"
                value={searchType}
                onChange={(e) =>
                  handleSearchTypeChange(e.target.value as SearchTypeKey)
                }
                aria-invalid={Boolean(errors.searchType)}
                className={`w-full h-9 pl-3 pr-8 text-xs sm:text-sm text-slate-800 bg-white border rounded-lg appearance-none cursor-pointer focus:outline-none focus:ring-1 transition-all ${errors.searchType
                  ? "border-red-500 focus:ring-red-500 focus:border-red-500"
                  : "border-slate-300 focus:ring-[#047457] focus:border-[#047457]"
                  }`}
              >
                {SEARCH_TYPE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
            </div>
            {errors.searchType && (
              <p className="text-[11px] text-red-600 mt-1 font-medium">
                {errors.searchType}
              </p>
            )}
          </div>

          <div className="w-full sm:w-64 md:w-72">
            <label
              htmlFor="search-patient-value"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Value <span className="text-red-500">*</span>
            </label>
            <input
              id="search-patient-value"
              type={isDigitOnlySearchType(searchType) ? "tel" : "text"}
              inputMode={isDigitOnlySearchType(searchType) ? "numeric" : "text"}
              maxLength={isDigitOnlySearchType(searchType) ? 10 : undefined}
              value={searchValue}
              onChange={(e) => handleValueChange(e.target.value)}
              placeholder="Enter value"
              aria-invalid={Boolean(errors.value)}
              className={`w-full h-9 px-3 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 bg-white border rounded-lg focus:outline-none focus:ring-1 transition-all ${errors.value
                ? "border-red-500 focus:ring-red-500 focus:border-red-500"
                : "border-slate-300 focus:ring-[#047457] focus:border-[#047457]"
                }`}
            />
            {errors.value && (
              <p className="text-[11px] text-red-600 mt-1 font-medium">
                {errors.value}
              </p>
            )}
          </div>

          <div className="shrink-0">
            <span
              className="hidden sm:block text-xs font-semibold mb-1.5 invisible select-none"
              aria-hidden="true"
            >
              Actions
            </span>
            <div className="flex items-center gap-2.5">
              <button
                type="submit"
                className="h-9 px-5 rounded-lg border border-[#047457] bg-[#047457] hover:bg-[#036048] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer flex-1 sm:flex-none"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Search</span>
              </button>
              <button
                type="button"
                onClick={handleClear}
                className="btn btn-outline !min-h-0 h-9 px-5 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer flex-1 sm:flex-none"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            </div>
          </div>
        </form>
      </div>

      <DataTable
        columns={columns}
        data={paginatedRecords}
        columnVisibility={columnVisibility}
        onColumnVisibilityChange={setColumnVisibility}
        stickyColumns={false}
        emptyMessage="No Data Available In Table"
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

    <CustomPanel
      isOpen={detailLoader.isOpen}
      onClose={detailLoader.close}
      title="Patient Details"
      width="680px"
      footer={
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={detailLoader.close}
            className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition cursor-pointer"
          >
            Close
          </button>
        </div>
      }
    >
      <RecordDetailPanelContent
        sectionTitle="Patient Details"
        subtitle={detailLoader.data?.patientName}
        isLoading={detailLoader.isLoading}
        error={detailLoader.error}
        isEmpty={!detailLoader.data}
        emptyMessage="No patient details found for the selected record."
        onRetry={detailLoader.retry}
        fields={
          detailLoader.data
            ? [
                { label: "S.No", value: detailLoader.data.sNo, mono: true },
                {
                  label: "UHID No",
                  value: detailLoader.data.uhidNo,
                  mono: true,
                },
                {
                  label: "Bill No",
                  value: detailLoader.data.billNo,
                  mono: true,
                },
                {
                  label: "Bill Date",
                  value: detailLoader.data.billDate,
                  mono: true,
                },
                {
                  label: "Patient Name",
                  value: detailLoader.data.patientName,
                },
                { label: "Age", value: detailLoader.data.age, mono: true },
                { label: "Father Name", value: detailLoader.data.fatherName },
                {
                  label: "Contact No",
                  value: detailLoader.data.contactNo,
                  mono: true,
                },
                {
                  label: "Alternate Contact",
                  value: detailLoader.data.alternateContact,
                  mono: true,
                },
                { label: "Email ID", value: detailLoader.data.emailId },
                {
                  label: "Recent Visit",
                  value: detailLoader.data.recentVisit,
                  mono: true,
                },
              ]
            : []
        }
      />
    </CustomPanel>
  </>
  );
};

export default SearchPatientTable;
