import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import type { ColumnDef, VisibilityState } from "@tanstack/react-table";
import { AlertCircle, ChevronDown, Loader2, RotateCcw, Search } from "lucide-react";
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
import { formatDateDDMMYYYY, parseDayTimestamp } from "@/lib/utils";
import {
  filterSearchPatientRecords,
  type SearchPatientRecord,
} from "@/mocks/searchPatient.mock";
import {
  isValidEmailFormat,
  isValidPhoneNumber,
  sanitizePhoneDigits,
} from "@/pages/auth/Login/authHelpers";
import {
  fetchSearchPatient,
  fetchSearchPatientMaster,
  type SearchPatientApiRecord,
} from "@/services/servicesApi";

const SEARCH_PATIENT_PAGE_SIZES = [5, 10, 20, 30];

interface SearchTypeOption {
  value: string;
  label: string;
}

const DEFAULT_SEARCH_TYPE_OPTIONS: SearchTypeOption[] = [
  { value: "1", label: "MobileNo" },
  { value: "2", label: "Email" },
  { value: "3", label: "BillNo" },
];

interface SearchFormErrors {
  searchType?: string;
  value?: string;
}

const normalizeDisplayText = (value?: string | number | null): string => {
  if (value === null || value === undefined) return "-";
  const text = String(value).trim();
  return text ? text : "-";
};

const formatApiDateValue = (value?: string | null): string => {
  if (!value) return "-";
  const trimmed = value.trim();
  if (
    !trimmed ||
    trimmed.startsWith("1900-01-01") ||
    trimmed.startsWith("01-01-1900")
  ) {
    return "-";
  }
  const formatted = formatDateDDMMYYYY(trimmed);
  return formatted || "-";
};

const mapSearchPatientApiRecord = (
  dto: SearchPatientApiRecord,
  index: number
): SearchPatientRecord => ({
  sNo: index + 1,
  uhidNo:
    dto.UHID_No !== null && dto.UHID_No !== undefined && Number(dto.UHID_No) > 0
      ? String(dto.UHID_No).trim()
      : "-",
  billNo: normalizeDisplayText(dto.BILL_NO),
  billDate: formatApiDateValue(dto.BILL_DATE),
  patientName: normalizeDisplayText(dto.PATIENT_NAME),
  age: normalizeDisplayText(dto.AGE),
  fatherName: normalizeDisplayText(dto.FH_Name),
  contactNo: normalizeDisplayText(dto.CONTACT_NO),
  alternateContact: normalizeDisplayText(dto.CONTACT_NO2),
  emailId: normalizeDisplayText(dto.EMAIL_ID),
  recentVisit: formatApiDateValue(dto.LATEST_REGISTRATION),
});

const getSearchTypeKind = (
  searchType: string,
  options: readonly SearchTypeOption[]
): "mobile" | "email" | "bill" => {
  const matched = options.find((opt) => opt.value === searchType);
  const label = matched?.label.toLowerCase() ?? "";
  if (searchType === "1" || label.includes("mobile")) return "mobile";
  if (searchType === "2" || label.includes("email")) return "email";
  return "bill";
};

const getValuePlaceholder = (kind: "mobile" | "email" | "bill"): string => {
  if (kind === "mobile") return "Enter Mobile Number";
  if (kind === "email") return "Enter Email ID";
  return "Enter Bill Number";
};

const getValueMaxLength = (kind: "mobile" | "email" | "bill"): number => {
  if (kind === "mobile") return 10;
  if (kind === "email") return 50;
  return 20;
};

const validateSearchInputs = (
  searchType: string,
  rawValue: string,
  options: readonly SearchTypeOption[]
): SearchFormErrors => {
  const errors: SearchFormErrors = {};
  const validValues = new Set(options.map((opt) => opt.value));

  if (!searchType || !validValues.has(searchType)) {
    errors.searchType = "Please select a valid Search Type.";
  }

  const trimmed = rawValue.trim();
  if (!trimmed) {
    errors.value = "Value is required.";
    return errors;
  }

  const kind = getSearchTypeKind(searchType, options);
  if (kind === "mobile") {
    if (!/^\d+$/.test(trimmed)) {
      errors.value = "MobileNo must contain digits only.";
    } else if (!isValidPhoneNumber(trimmed)) {
      errors.value = "Enter a valid 10-digit mobile number.";
    }
  } else if (kind === "email") {
    if (!isValidEmailFormat(trimmed)) {
      errors.value = "Enter a valid email address.";
    }
  }

  return errors;
};

const SearchPatientTable: React.FC = () => {
  const [searchTypeOptions, setSearchTypeOptions] = useState<SearchTypeOption[]>(
    DEFAULT_SEARCH_TYPE_OPTIONS
  );
  const [searchType, setSearchType] = useState<string>(
    DEFAULT_SEARCH_TYPE_OPTIONS[0].value
  );
  const [searchValue, setSearchValue] = useState("");
  const [errors, setErrors] = useState<SearchFormErrors>({});
  const [records, setRecords] = useState<SearchPatientRecord[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [lastSubmittedSearch, setLastSubmittedSearch] = useState<{
    recordType: number;
    searchValue: string;
  } | null>(null);

  const searchAbortRef = useRef<AbortController | null>(null);

  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});

  const loadDetailById = useCallback(
    (recordKey: string) => fetchSearchPatientRecordById(recordKey, records),
    [records]
  );

  const detailLoader = useRecordDetailLoader<SearchPatientRecord, string>(
    loadDetailById
  );

  useEffect(() => {
    const controller = new AbortController();

    const loadMaster = async () => {
      try {
        const master = await fetchSearchPatientMaster(controller.signal);
        const mappedOptions = (master.Patientsearch ?? [])
          .filter((item) => item?.Id && item?.Value)
          .map((item) => ({
            value: String(item.Id).trim(),
            label: String(item.Value).trim(),
          }));

        if (mappedOptions.length > 0) {
          setSearchTypeOptions(mappedOptions);
          setSearchType((prev) =>
            mappedOptions.some((opt) => opt.value === prev)
              ? prev
              : mappedOptions[0].value
          );
        }
      } catch (err) {
        if (axios.isCancel(err)) return;
      }
    };

    void loadMaster();

    return () => {
      controller.abort();
      searchAbortRef.current?.abort();
    };
  }, []);

  const handleViewPatient = useCallback(
    (record: SearchPatientRecord) => {
      detailLoader.openById(String(record.sNo));
    },
    [detailLoader]
  );

  const resetPage = useCallback(() => setCurrentPage(1), []);
  const debouncedSearch = useDebouncedSearch(search, resetPage, 150);

  const activeKind = useMemo(
    () => getSearchTypeKind(searchType, searchTypeOptions),
    [searchType, searchTypeOptions]
  );

  const executePatientSearch = useCallback(
    async (recordType: number, queryValue: string) => {
      searchAbortRef.current?.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;

      setIsSearching(true);
      setApiError(null);
      setLastSubmittedSearch({ recordType, searchValue: queryValue });

      try {
        const apiRecords = await fetchSearchPatient(
          { recordType, searchValue: queryValue },
          controller.signal
        );

        const mapped = apiRecords.map((item, idx) =>
          mapSearchPatientApiRecord(item, idx)
        );
        setRecords(mapped);
        setHasSearched(true);
        setCurrentPage(1);
      } catch (err) {
        if (axios.isCancel(err)) return;

        let message = "Unable to fetch patient records. Please try again.";
        if (axios.isAxiosError(err)) {
          const serverMsg =
            (err.response?.data as { Message?: string; message?: string } | undefined)
              ?.Message ||
            (err.response?.data as { Message?: string; message?: string } | undefined)
              ?.message;
          if (serverMsg && typeof serverMsg === "string") {
            message = serverMsg;
          } else if (err.response?.status === 500) {
            message =
              "Patient search failed on the server (HTTP 500). Please verify the search input or try again later.";
          }
        }
        setRecords([]);
        setHasSearched(true);
        setApiError(message);
      } finally {
        if (searchAbortRef.current === controller) {
          setIsSearching(false);
        }
      }
    },
    []
  );

  const handleSearchTypeChange = (nextType: string) => {
    setSearchType(nextType);
    setSearchValue("");
    setErrors({});
    setApiError(null);
  };

  const handleValueChange = (nextRawValue: string) => {
    const nextValue =
      activeKind === "mobile"
        ? sanitizePhoneDigits(nextRawValue).slice(0, 10)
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
    const validationErrors = validateSearchInputs(
      searchType,
      searchValue,
      searchTypeOptions
    );
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    const numericType = Number(searchType);
    if (!Number.isFinite(numericType) || numericType <= 0) {
      setErrors({ searchType: "Please select a valid Search Type." });
      return;
    }

    setErrors({});
    void executePatientSearch(numericType, searchValue.trim());
  };

  const handleClear = () => {
    searchAbortRef.current?.abort();
    setSearchType(searchTypeOptions[0]?.value ?? DEFAULT_SEARCH_TYPE_OPTIONS[0].value);
    setSearchValue("");
    setSearch("");
    setErrors({});
    setApiError(null);
    setRecords([]);
    setHasSearched(false);
    setIsSearching(false);
    setLastSubmittedSearch(null);
    setCurrentPage(1);
  };

  const filteredRecords = useMemo(() => {
    if (!hasSearched && records.length === 0) {
      return [];
    }
    return filterSearchPatientRecords(records, debouncedSearch);
  }, [hasSearched, records, debouncedSearch]);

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
                onChange={(e) => handleSearchTypeChange(e.target.value)}
                aria-invalid={Boolean(errors.searchType)}
                className={`w-full h-9 pl-3 pr-8 text-xs sm:text-sm text-slate-800 bg-white border rounded-lg appearance-none cursor-pointer focus:outline-none focus:ring-1 transition-all ${errors.searchType
                  ? "border-red-500 focus:ring-red-500 focus:border-red-500"
                  : "border-slate-300 focus:ring-[#047457] focus:border-[#047457]"
                  }`}
              >
                {searchTypeOptions.map((option) => (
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
              type={activeKind === "mobile" ? "tel" : activeKind === "email" ? "email" : "text"}
              inputMode={activeKind === "mobile" ? "numeric" : "text"}
              maxLength={getValueMaxLength(activeKind)}
              value={searchValue}
              onChange={(e) => handleValueChange(e.target.value)}
              placeholder={getValuePlaceholder(activeKind)}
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
                disabled={isSearching}
                className="h-9 px-5 rounded-lg border border-[#047457] bg-[#047457] hover:bg-[#036048] disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer flex-1 sm:flex-none"
              >
                {isSearching ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Search className="w-3.5 h-3.5" />
                )}
                <span>{isSearching ? "Searching..." : "Search"}</span>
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

      {apiError && (
        <div
          role="alert"
          className="mx-4 sm:mx-5 mt-4 p-3.5 rounded-xl border border-red-200 bg-red-50/90 text-red-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 text-xs sm:text-sm">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <span>{apiError}</span>
          </div>
          {lastSubmittedSearch && (
            <button
              type="button"
              onClick={() =>
                void executePatientSearch(
                  lastSubmittedSearch.recordType,
                  lastSubmittedSearch.searchValue
                )
              }
              disabled={isSearching}
              className="px-3 py-1.5 rounded-lg border border-red-300 bg-white hover:bg-red-50 text-xs font-semibold text-red-700 cursor-pointer self-start sm:self-auto shrink-0"
            >
              Retry
            </button>
          )}
        </div>
      )}

      <DataTable
        columns={columns}
        data={paginatedRecords}
        isLoading={isSearching}
        columnVisibility={columnVisibility}
        onColumnVisibilityChange={setColumnVisibility}
        stickyColumns={false}
        emptyMessage={
          isSearching
            ? "Searching patient records..."
            : "No Data Available In Table"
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
