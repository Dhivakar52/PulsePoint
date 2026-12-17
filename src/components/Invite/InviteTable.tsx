import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import type { ColumnDef, VisibilityState } from "@tanstack/react-table";
import { AlertCircle, Users } from "lucide-react";
import { ActionMenu } from "@/common/ActionMenu";
import { CustomPanel } from "@/common/CustomPanel";
import { DataTable } from "@/common/Datatable";
import { FilterGrid } from "@/common/FilterGrid";
import { Pagination } from "@/common/Pagination";
import { TableToolbarActions } from "@/common/TableToolbarActions";
import { RecordDetailPanelContent } from "@/components/shared/RecordDetailPanelContent";
import { DatePicker } from "@/components/ui/date-picker";
import { toast } from "@/components/ui/sonner";
import { DEFAULT_TENANT_ID } from "@/constants/requestActionConstants";
import { useDebouncedSearch } from "@/hooks/useDebouncedSearch";
import { useRecordDetailLoader } from "@/hooks/useRecordDetailLoader";
import { fetchInviteRecordById } from "@/lib/recordDetailHelpers";
import { formatIsoToApiDDMMYYYY } from "@/lib/surveyResponseHelpers";
import { exportToCsv, formatDateDDMMYYYY } from "@/lib/utils";
import {
  EMPTY_INVITE_FILTERS,
  normalizeInviteDayTime,
  validateInviteDateRange,
  type InviteFilterValues,
  type InviteRecord,
} from "@/mocks/invite.mock";
import {
  extractApiTotalCount,
  fetchInviteList,
  fetchInviteMaster,
  type AdminInviteApiRecord,
} from "@/services/servicesApi";
import { useAuthStore } from "@/store/useAuthStore";

const INVITE_PAGE_SIZES = [5, 10, 20, 30];

interface InviteSurveyOption {
  value: string;
  label: string;
}

const cleanDisplayText = (value: unknown, fallback = "-"): string => {
  if (value === null || value === undefined) return fallback;
  const text = String(value).trim();
  if (!text || text === "null") return fallback;
  return text;
};

const formatInviteDateValue = (value?: string | null): string => {
  if (!value) return "-";
  const trimmed = value.trim();
  if (
    !trimmed ||
    trimmed === "null" ||
    trimmed.startsWith("1900-01-01") ||
    trimmed.startsWith("01-01-1900") ||
    trimmed.startsWith("0001-01-01")
  ) {
    return "-";
  }
  if (/^\d{2}-\d{2}-\d{4}$/.test(trimmed)) {
    return trimmed;
  }
  const formatted = formatDateDDMMYYYY(trimmed);
  return formatted || trimmed;
};

const mapInviteApiRecord = (
  dto: AdminInviteApiRecord,
  index: number,
  pageNo: number,
  pageSize: number
): InviteRecord => ({
  sNo: (pageNo - 1) * pageSize + index + 1,
  inviteId:
    dto.PatientInviteID !== null &&
    dto.PatientInviteID !== undefined &&
    dto.PatientInviteID > 0
      ? String(dto.PatientInviteID)
      : "-",
  uhidNo:
    dto.UHID !== null &&
    dto.UHID !== undefined &&
    String(dto.UHID).trim() !== "" &&
    String(dto.UHID).trim() !== "0"
      ? String(dto.UHID).trim()
      : "-",
  patientName: cleanDisplayText(dto.PatientName),
  billNo: cleanDisplayText(dto.BillNo),
  surveyName: cleanDisplayText(dto.SurveyName),
  firstInviteSentOn: formatInviteDateValue(dto.InviteSentAt),
  secondInviteSentOn: formatInviteDateValue(dto.RemainderSentAt),
  thirdInviteSentOn: "-",
  departmentName: cleanDisplayText(dto.DepartmentName),
  status: cleanDisplayText(dto.Status),
  inviteCreatedAt: formatInviteDateValue(dto.InviteCreatedAt),
  isResponded: Boolean(dto.IsResponsed),
});

const InviteTable: React.FC = () => {
  const storeTenantId = useAuthStore((state) => state.tenantId);
  const tenantId =
    storeTenantId != null && Number.isInteger(storeTenantId) && storeTenantId > 0
      ? storeTenantId
      : DEFAULT_TENANT_ID;

  const [records, setRecords] = useState<InviteRecord[]>([]);
  const [totalRecords, setTotalRecords] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [surveyOptions, setSurveyOptions] = useState<InviteSurveyOption[]>([]);

  const listAbortRef = useRef<AbortController | null>(null);

  const [search, setSearch] = useState("");
  const [appliedFilters, setAppliedFilters] = useState<InviteFilterValues>(
    EMPTY_INVITE_FILTERS
  );

  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
  const [draftFilters, setDraftFilters] = useState<InviteFilterValues>(
    EMPTY_INVITE_FILTERS
  );
  const [dateError, setDateError] = useState("");

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});

  const loadDetailById = useCallback(
    (inviteId: string) => fetchInviteRecordById(inviteId, records),
    [records]
  );

  const detailLoader = useRecordDetailLoader<InviteRecord, string>(
    loadDetailById
  );

  const handleViewInvite = useCallback(
    (record: InviteRecord) => {
      detailLoader.openById(record.inviteId);
    },
    [detailLoader]
  );

  const resetPage = useCallback(() => setCurrentPage(1), []);
  const debouncedSearch = useDebouncedSearch(search, resetPage, 300);

  useEffect(() => {
    const controller = new AbortController();

    const loadMaster = async () => {
      try {
        const master = await fetchInviteMaster(tenantId, controller.signal);
        const mapped = (master.PatientDepartment ?? [])
          .filter(
            (item) =>
              item?.Id &&
              item.Id !== "0" &&
              item?.Value &&
              item.Value.trim() !== ""
          )
          .map((item) => ({
            value: String(item.Id).trim(),
            label: String(item.Value).trim(),
          }));

        setSurveyOptions(mapped);
      } catch (err) {
        if (axios.isCancel(err)) return;
      }
    };

    void loadMaster();

    return () => {
      controller.abort();
    };
  }, [tenantId]);

  const loadInvites = useCallback(async () => {
    listAbortRef.current?.abort();
    const controller = new AbortController();
    listAbortRef.current = controller;

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const uhidDigits = appliedFilters.uhidNo.replace(/\D/g, "");
      const parsedUhid = uhidDigits ? Number(uhidDigits) : undefined;
      const parsedSurveyId = appliedFilters.surveyName
        ? Number(appliedFilters.surveyName)
        : undefined;

      const apiRows = await fetchInviteList(
        {
          tenantId,
          searchText: debouncedSearch.trim() || undefined,
          uhid:
            parsedUhid && Number.isFinite(parsedUhid) && parsedUhid > 0
              ? parsedUhid
              : undefined,
          billNo: appliedFilters.billNo.trim() || undefined,
          patientName: appliedFilters.patientName.trim() || undefined,
          surveyId:
            parsedSurveyId &&
            Number.isFinite(parsedSurveyId) &&
            parsedSurveyId > 0
              ? parsedSurveyId
              : undefined,
          startDate:
            formatIsoToApiDDMMYYYY(appliedFilters.startDate) || undefined,
          endDate: formatIsoToApiDDMMYYYY(appliedFilters.endDate) || undefined,
          pageNo: currentPage,
          recordCount: pageSize,
        },
        controller.signal
      );

      if (controller.signal.aborted) return;

      const mapped = apiRows.map((row, idx) =>
        mapInviteApiRecord(row, idx, currentPage, pageSize)
      );
      const total = extractApiTotalCount(apiRows, mapped.length);

      setRecords(mapped);
      setTotalRecords(total);
    } catch (err) {
      if (axios.isCancel(err) || controller.signal.aborted) return;

      let msg = "Unable to load invite records.";
      if (axios.isAxiosError(err)) {
        const serverMsg =
          (err.response?.data as { Message?: string; message?: string } | undefined)
            ?.Message ||
          (err.response?.data as { Message?: string; message?: string } | undefined)
            ?.message;
        if (serverMsg && typeof serverMsg === "string") {
          msg = serverMsg;
        }
      } else if (err instanceof Error && err.message.trim()) {
        msg = err.message;
      }

      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      if (listAbortRef.current === controller) {
        setIsLoading(false);
      }
    }
  }, [tenantId, debouncedSearch, appliedFilters, currentPage, pageSize]);

  useEffect(() => {
    void loadInvites();
    return () => {
      listAbortRef.current?.abort();
    };
  }, [loadInvites]);

  const activeFilterCount =
    (appliedFilters.uhidNo.trim() ? 1 : 0) +
    (appliedFilters.billNo.trim() ? 1 : 0) +
    (appliedFilters.patientName.trim() ? 1 : 0) +
    (appliedFilters.surveyName ? 1 : 0) +
    (appliedFilters.startDate ? 1 : 0) +
    (appliedFilters.endDate ? 1 : 0);

  const hasActiveFilters = activeFilterCount > 0;

  const handleOpenFilterPanel = () => {
    setDraftFilters(appliedFilters);
    setDateError("");
    setIsFilterPanelOpen(true);
  };

  const handleCloseFilterPanel = () => {
    setDateError("");
    setIsFilterPanelOpen(false);
  };

  const handleApplyFilters = () => {
    const validationError = validateInviteDateRange(
      draftFilters.startDate,
      draftFilters.endDate
    );
    if (validationError) {
      setDateError(validationError);
      toast.error(validationError);
      return;
    }

    setAppliedFilters({
      uhidNo: draftFilters.uhidNo.replace(/\D/g, ""),
      billNo: draftFilters.billNo.trim(),
      patientName: draftFilters.patientName.trim(),
      surveyName: draftFilters.surveyName,
      startDate: draftFilters.startDate,
      endDate: draftFilters.endDate,
    });
    setDateError("");
    setCurrentPage(1);
    setIsFilterPanelOpen(false);
    toast.success("Filters applied successfully.");
  };

  const handleResetFilters = () => {
    setDraftFilters(EMPTY_INVITE_FILTERS);
    setAppliedFilters(EMPTY_INVITE_FILTERS);
    setDateError("");
    setCurrentPage(1);
    toast.info("Filters cleared.");
  };

  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const handleExport = () => {
    const exportData = records.map((r) => ({
      "S No": r.sNo,
      "Invite ID": r.inviteId,
      "UHID No": r.uhidNo,
      "Patient Name": r.patientName,
      "Bill No": r.billNo,
      "Survey Name": r.surveyName,
      "First Invite sent on": r.firstInviteSentOn,
      "Second Invite sent on": r.secondInviteSentOn,
      "3rd Invite sent on": r.thirdInviteSentOn,
    }));
    exportToCsv(exportData, "invites.csv");
    toast.success("Invites exported to CSV successfully.");
  };

  const columns = useMemo<ColumnDef<InviteRecord>[]>(
    () => [
      {
        accessorKey: "sNo",
        header: "S No",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-700">
            {row.original.sNo}
          </span>
        ),
      },
      {
        accessorKey: "inviteId",
        header: "Invite ID",
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold text-slate-800">
            {row.original.inviteId}
          </span>
        ),
      },
      {
        accessorKey: "uhidNo",
        header: "UHID No",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-700">
            {row.original.uhidNo}
          </span>
        ),
      },
      {
        accessorKey: "patientName",
        header: "Patient Name",
        cell: ({ row }) => (
          <span className="font-medium text-slate-800 whitespace-nowrap">
            {row.original.patientName}
          </span>
        ),
      },
      {
        accessorKey: "billNo",
        header: "Bill No",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-700">
            {row.original.billNo}
          </span>
        ),
      },
      {
        accessorKey: "surveyName",
        header: "Survey Name",
        cell: ({ row }) => (
          <span className="text-xs text-slate-700 font-medium whitespace-nowrap">
            {row.original.surveyName}
          </span>
        ),
      },
      {
        accessorKey: "firstInviteSentOn",
        header: "First Invite sent on",
        sortingFn: (rowA, rowB) => {
          const a = normalizeInviteDayTime(rowA.original.firstInviteSentOn) ?? 0;
          const b = normalizeInviteDayTime(rowB.original.firstInviteSentOn) ?? 0;
          return a - b;
        },
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-600 whitespace-nowrap">
            {row.original.firstInviteSentOn}
          </span>
        ),
      },
      {
        accessorKey: "secondInviteSentOn",
        header: "Second Invite sent on",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-600 whitespace-nowrap">
            {row.original.secondInviteSentOn}
          </span>
        ),
      },
      {
        accessorKey: "thirdInviteSentOn",
        header: "3rd Invite sent on",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-600 whitespace-nowrap">
            {row.original.thirdInviteSentOn}
          </span>
        ),
      },
      {
        id: "action",
        header: "Action",
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => (
          <ActionMenu item={row.original} onView={handleViewInvite} />
        ),
      },
    ],
    [handleViewInvite]
  );

  const filterPanelContent = (
    <FilterGrid className="text-xs">
      <div>
        <label
          htmlFor="invite-filter-uhid"
          className="block text-xs font-semibold text-slate-700 mb-1.5"
        >
          UHID No
        </label>
        <input
          id="invite-filter-uhid"
          type="text"
          inputMode="numeric"
          value={draftFilters.uhidNo}
          onChange={(e) =>
            setDraftFilters((prev) => ({
              ...prev,
              uhidNo: e.target.value.replace(/\D/g, ""),
            }))
          }
          placeholder="Enter UHID No"
          className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-700 placeholder:text-slate-400 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 transition"
        />
      </div>

      <div>
        <label
          htmlFor="invite-filter-bill"
          className="block text-xs font-semibold text-slate-700 mb-1.5"
        >
          Bill No
        </label>
        <input
          id="invite-filter-bill"
          type="text"
          value={draftFilters.billNo}
          onChange={(e) =>
            setDraftFilters((prev) => ({ ...prev, billNo: e.target.value }))
          }
          placeholder="Enter Bill No"
          className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-700 placeholder:text-slate-400 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 transition"
        />
      </div>

      <div>
        <label
          htmlFor="invite-filter-patient"
          className="block text-xs font-semibold text-slate-700 mb-1.5"
        >
          Patient Name
        </label>
        <input
          id="invite-filter-patient"
          type="text"
          value={draftFilters.patientName}
          onChange={(e) =>
            setDraftFilters((prev) => ({
              ...prev,
              patientName: e.target.value,
            }))
          }
          placeholder="Enter Patient Name"
          className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-700 placeholder:text-slate-400 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 transition"
        />
      </div>

      <div>
        <label
          htmlFor="invite-filter-survey"
          className="block text-xs font-semibold text-slate-700 mb-1.5"
        >
          Survey Name
        </label>
        <select
          id="invite-filter-survey"
          className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-700 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 transition"
          value={draftFilters.surveyName}
          onChange={(e) =>
            setDraftFilters((prev) => ({ ...prev, surveyName: e.target.value }))
          }
        >
          <option value="">Select</option>
          {surveyOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <span className="block text-xs font-semibold text-slate-700 mb-1.5">
          Start Date
        </span>
        <DatePicker
          id="invite-filter-start-date"
          value={draftFilters.startDate}
          onChange={(val) => {
            setDraftFilters((prev) => ({ ...prev, startDate: val }));
            setDateError(validateInviteDateRange(val, draftFilters.endDate));
          }}
          placeholder="Select start date"
          allowClear
          maxDate={draftFilters.endDate || undefined}
        />
      </div>

      <div>
        <span className="block text-xs font-semibold text-slate-700 mb-1.5">
          End Date
        </span>
        <DatePicker
          id="invite-filter-end-date"
          value={draftFilters.endDate}
          onChange={(val) => {
            setDraftFilters((prev) => ({ ...prev, endDate: val }));
            setDateError(validateInviteDateRange(draftFilters.startDate, val));
          }}
          placeholder="Select end date"
          allowClear
          minDate={draftFilters.startDate || undefined}
        />
      </div>

      {dateError && (
        <p className="sm:col-span-2 text-[11px] text-rose-600 font-medium">
          {dateError}
        </p>
      )}
    </FilterGrid>
  );

  return (
    <>
      <section className="card bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        {/* Top Header matching My Request reference layout */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
          {/* Left: Icon Badge + Title + Subtitle */}
          <div className="flex items-center gap-3 min-w-0 xl:shrink-0">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100/60 shadow-xs">
              <Users className="w-5 h-5 text-blue-600" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
                Invite
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                View and manage survey invite records
              </p>
            </div>
          </div>

          {/* Right: Show/Hide Columns, Search & Action Toolbar */}
          <TableToolbarActions
            columns={columns}
            columnVisibility={columnVisibility}
            onColumnVisibilityChange={setColumnVisibility}
            searchValue={search}
            onSearchChange={setSearch}
            searchDelay={0}
            searchPlaceholder="Search Invite ID / UHID / Patient / Bill No / Survey"
            searchAllowClear
            isFilterOpen={isFilterPanelOpen}
            onOpenFilter={handleOpenFilterPanel}
            onCloseFilter={handleCloseFilterPanel}
            onApplyFilters={handleApplyFilters}
            onClearFilters={handleResetFilters}
            filterPanelTitle="Filter Invites"
            filterPanelContent={filterPanelContent}
            hasActiveFilters={hasActiveFilters}
            activeFilterCount={activeFilterCount}
            onExport={handleExport}
            exportTitle="Export Invites CSV"
            onPrint={() => window.print()}
            showFilterAction={true}
          />
        </div>

        {/* Error Alert Banner */}
        {errorMessage && (
          <div
            role="alert"
            className="mx-4 sm:mx-5 mt-4 p-3.5 rounded-xl border border-red-200 bg-red-50/90 text-red-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
          >
            <div className="flex items-start gap-2.5 text-xs sm:text-sm">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => void loadInvites()}
              disabled={isLoading}
              className="px-3 py-1.5 rounded-lg border border-red-300 bg-white hover:bg-red-50 text-xs font-semibold text-red-700 cursor-pointer self-start sm:self-auto shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {/* Reused DataTable Component */}
        <DataTable
          columns={columns}
          data={records}
          isLoading={isLoading}
          columnVisibility={columnVisibility}
          onColumnVisibilityChange={setColumnVisibility}
          stickyColumns={false}
          emptyMessage={
            isLoading
              ? "Loading invite records..."
              : debouncedSearch || hasActiveFilters
              ? "No invites match your search or filter criteria."
              : "No invite records found."
          }
          tableClassName="tbl"
          headerClassName="bg-[#0B132B]"
          headCellClassName="text-xs font-semibold text-white tracking-normal py-3.5 px-4"
          cellClassName="py-3.5 px-4 text-xs border-b border-slate-100"
          rowClassName="hover:bg-slate-50/80 transition"
        />

        {/* Reused Pagination Component */}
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
              pageSizeOptions={INVITE_PAGE_SIZES}
            />
          </div>
        )}
      </section>

      <CustomPanel
        isOpen={detailLoader.isOpen}
        onClose={detailLoader.close}
        title="Invite Details"
        width="640px"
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
          sectionTitle="Invite Details"
          subtitle={detailLoader.data?.inviteId}
          isLoading={detailLoader.isLoading}
          error={detailLoader.error}
          isEmpty={!detailLoader.data}
          emptyMessage="No invite details found for the selected record."
          onRetry={detailLoader.retry}
          fields={
            detailLoader.data
              ? [
                { label: "S No", value: detailLoader.data.sNo, mono: true },
                {
                  label: "Invite ID",
                  value: detailLoader.data.inviteId,
                  mono: true,
                },
                {
                  label: "UHID No",
                  value: detailLoader.data.uhidNo,
                  mono: true,
                },
                {
                  label: "Patient Name",
                  value: detailLoader.data.patientName,
                },
                {
                  label: "Bill No",
                  value: detailLoader.data.billNo,
                  mono: true,
                },
                {
                  label: "Survey Name",
                  value: detailLoader.data.surveyName,
                },
                ...(detailLoader.data.departmentName &&
                detailLoader.data.departmentName !== "-"
                  ? [
                      {
                        label: "Department Name",
                        value: detailLoader.data.departmentName,
                      },
                    ]
                  : []),
                ...(detailLoader.data.status && detailLoader.data.status !== "-"
                  ? [
                      {
                        label: "Status",
                        value: detailLoader.data.status,
                      },
                    ]
                  : []),
                {
                  label: "First Invite sent on",
                  value: detailLoader.data.firstInviteSentOn,
                  mono: true,
                },
                {
                  label: "Second Invite sent on",
                  value: detailLoader.data.secondInviteSentOn,
                  mono: true,
                },
                {
                  label: "3rd Invite sent on",
                  value: detailLoader.data.thirdInviteSentOn,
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

export default InviteTable;
