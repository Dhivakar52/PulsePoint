import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import type { ColumnDef, VisibilityState } from "@tanstack/react-table";
import { AlertCircle, Barcode, Loader2, QrCode } from "lucide-react";
import { ActionMenu } from "@/common/ActionMenu";
import { CustomPanel } from "@/common/CustomPanel";
import { DataTable } from "@/common/Datatable";
import { FilterGrid } from "@/common/FilterGrid";
import { Pagination } from "@/common/Pagination";
import { TableToolbarActions } from "@/common/TableToolbarActions";
import { RecordDetailPanelContent } from "@/components/shared/RecordDetailPanelContent";
import { Badge } from "@/components/ui/badge";
import { DatePicker } from "@/components/ui/date-picker";
import { toast } from "@/components/ui/sonner";
import { DEFAULT_TENANT_ID } from "@/constants/requestActionConstants";
import { useDebouncedSearch } from "@/hooks/useDebouncedSearch";
import { useRecordDetailLoader } from "@/hooks/useRecordDetailLoader";
import { fetchRedemptionRecordById } from "@/lib/recordDetailHelpers";
import { formatIsoToApiDDMMYYYY } from "@/lib/surveyResponseHelpers";
import { exportToCsv, formatDateDDMMYYYY } from "@/lib/utils";
import {
  EMPTY_REDEMPTION_FILTERS,
  normalizeRedemptionDayTime,
  validateRedemptionDateRange,
  type RedemptionFilterValues,
  type RedemptionRecord,
} from "@/mocks/redemption.mock";
import {
  extractApiTotalCount,
  fetchCanteenList,
  fetchRedemptionMaster,
  savePatientCanteen,
  type CanteenApiRecord,
} from "@/services/servicesApi";
import { useAuthStore } from "@/store/useAuthStore";

const REDEMPTION_PAGE_SIZES = [5, 10, 20, 30];

interface RedemptionSurveyOption {
  value: string;
  label: string;
}

const cleanDisplayText = (value: unknown, fallback = "-"): string => {
  if (value === null || value === undefined) return fallback;
  const text = String(value).trim();
  if (!text || text === "null") return fallback;
  return text;
};

const formatRedemptionDate = (value?: string | null): string => {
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
  if (/^\d{2}-\d{2}-\d{4}/.test(trimmed)) {
    return trimmed;
  }
  const formatted = formatDateDDMMYYYY(trimmed);
  return formatted || trimmed;
};

const isRedeemedStatus = (status: string): boolean =>
  status.trim().toLowerCase().includes("redeem");

const mapCanteenApiRecord = (
  dto: CanteenApiRecord,
  index: number,
  pageNo: number,
  pageSize: number
): RedemptionRecord => ({
  sNo: (pageNo - 1) * pageSize + index + 1,
  uhidNo:
    dto.UHID !== null &&
    dto.UHID !== undefined &&
    String(dto.UHID).trim() !== "" &&
    String(dto.UHID).trim() !== "0"
      ? String(dto.UHID).trim()
      : "-",
  billNo: cleanDisplayText(dto.BillNo),
  patientName: cleanDisplayText(dto.PatientName),
  surveyName: cleanDisplayText(dto.SurveyName),
  redemption: cleanDisplayText(dto.Redemption || dto.RedemptionStatus, "Pending"),
  redemptionDate: formatRedemptionDate(dto.ReedemedAt ?? dto.RedeemedAt),
  redemptionBy: cleanDisplayText(dto.RedemptionBy),
  patientRedemptionId: dto.PatientRedemptionID ?? undefined,
  patientQrCodeId: dto.PatientQRcodeID ?? undefined,
  couponCode: dto.CouponCode ? String(dto.CouponCode).trim() : undefined,
  redeemAmount: dto.AmountRedeemed ?? dto.RedeemAmount ?? undefined,
});

const RedemptionTable: React.FC = () => {
  const storeTenantId = useAuthStore((state) => state.tenantId);
  const authUserId = useAuthStore((state) => state.userId);
  const roleId = useAuthStore((state) => state.roleId);
  const roleName = useAuthStore((state) => state.roleName);

  const tenantId =
    storeTenantId != null && Number.isInteger(storeTenantId) && storeTenantId > 0
      ? storeTenantId
      : DEFAULT_TENANT_ID;

  const isCanteenStaff =
    roleId === 4 || (roleName?.toLowerCase().includes("canteen") ?? false);

  const [records, setRecords] = useState<RedemptionRecord[]>([]);
  const [totalRecords, setTotalRecords] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [surveyOptions, setSurveyOptions] = useState<RedemptionSurveyOption[]>(
    []
  );

  const [isCouponModalOpen, setIsCouponModalOpen] = useState(false);
  const [couponCode, setCouponCode] = useState("");
  const [couponError, setCouponError] = useState("");
  const [isSubmittingCoupon, setIsSubmittingCoupon] = useState(false);

  const listAbortRef = useRef<AbortController | null>(null);

  const [search, setSearch] = useState("");
  const [appliedFilters, setAppliedFilters] = useState<RedemptionFilterValues>(
    EMPTY_REDEMPTION_FILTERS
  );

  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
  const [draftFilters, setDraftFilters] = useState<RedemptionFilterValues>(
    EMPTY_REDEMPTION_FILTERS
  );
  const [dateError, setDateError] = useState("");

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});

  const loadDetailById = useCallback(
    (recordKey: string) => fetchRedemptionRecordById(recordKey, records),
    [records]
  );

  const detailLoader = useRecordDetailLoader<RedemptionRecord, string>(
    loadDetailById
  );

  const handleViewRedemption = useCallback(
    (record: RedemptionRecord) => {
      const lookupKey =
        record.patientRedemptionId !== undefined
          ? String(record.patientRedemptionId)
          : String(record.sNo);
      detailLoader.openById(lookupKey);
    },
    [detailLoader]
  );

  const resetPage = useCallback(() => setCurrentPage(1), []);
  const debouncedSearch = useDebouncedSearch(search, resetPage, 300);

  useEffect(() => {
    const controller = new AbortController();

    const loadMaster = async () => {
      try {
        const master = await fetchRedemptionMaster(tenantId, controller.signal);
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

  const loadRedemptions = useCallback(async () => {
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

      const apiRows = await fetchCanteenList(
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
        mapCanteenApiRecord(row, idx, currentPage, pageSize)
      );
      const total = extractApiTotalCount(apiRows, mapped.length);

      setRecords(mapped);
      setTotalRecords(total);
    } catch (err) {
      if (axios.isCancel(err) || controller.signal.aborted) return;

      let msg = "Unable to load redemption records.";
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
    void loadRedemptions();
    return () => {
      listAbortRef.current?.abort();
    };
  }, [loadRedemptions]);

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
    const validationError = validateRedemptionDateRange(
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
    setDraftFilters(EMPTY_REDEMPTION_FILTERS);
    setAppliedFilters(EMPTY_REDEMPTION_FILTERS);
    setDateError("");
    setCurrentPage(1);
    toast.info("Filters cleared.");
  };

  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const handleExport = () => {
    const exportData = records.map((r) => ({
      "S.No": r.sNo,
      "UHID No": r.uhidNo,
      "Bill No": r.billNo,
      "Patient Name": r.patientName,
      "Survey Name": r.surveyName,
      Redemption: r.redemption,
      "Redemption Date": r.redemptionDate || "-",
      "Redemption By": r.redemptionBy || "-",
    }));
    exportToCsv(exportData, "redemptions.csv");
    toast.success("Redemptions exported to CSV successfully.");
  };

  const handleCouponSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmedCode = couponCode.trim();
    if (!trimmedCode) {
      setCouponError("Coupon Code is required.");
      return;
    }
    if (trimmedCode.length > 10) {
      setCouponError("Coupon Code cannot exceed 10 characters.");
      return;
    }

    setCouponError("");
    setIsSubmittingCoupon(true);

    try {
      const msg = await savePatientCanteen({
        CouponCode: trimmedCode,
        RedeemedBy: authUserId ?? 0,
        TenantID: tenantId,
      });

      const isSuccess = msg.toLowerCase().includes("validated successfully");
      if (isSuccess) {
        toast.success(msg || "Coupon code validated successfully.");
        setCouponCode("");
        setIsCouponModalOpen(false);
        void loadRedemptions();
      } else {
        toast.error(msg || "Unable to validate coupon code.");
        setCouponError(msg || "Unable to validate coupon code.");
      }
    } catch (err) {
      let msg = "Unable to redeem coupon code.";
      if (axios.isAxiosError(err)) {
        const serverMsg =
          (err.response?.data as { Message?: string; message?: string } | undefined)
            ?.Message ||
          (err.response?.data as { Message?: string; message?: string } | undefined)
            ?.message;
        if (serverMsg && typeof serverMsg === "string") msg = serverMsg;
      }
      toast.error(msg);
      setCouponError(msg);
    } finally {
      setIsSubmittingCoupon(false);
    }
  };

  const columns = useMemo<ColumnDef<RedemptionRecord>[]>(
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
          <span className="font-mono text-xs font-semibold text-slate-800">
            {row.original.uhidNo}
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
        accessorKey: "patientName",
        header: "Patient Name",
        cell: ({ row }) => (
          <span className="font-medium text-slate-800 whitespace-nowrap">
            {row.original.patientName}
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
        accessorKey: "redemption",
        header: "Redemption",
        cell: ({ row }) => (
          <Badge
            variant={
              isRedeemedStatus(row.original.redemption) ? "success" : "warning"
            }
          >
            {row.original.redemption}
          </Badge>
        ),
      },
      {
        accessorKey: "redemptionDate",
        header: "Redemption Date",
        sortingFn: (rowA, rowB) => {
          const a =
            normalizeRedemptionDayTime(rowA.original.redemptionDate) ?? 0;
          const b =
            normalizeRedemptionDayTime(rowB.original.redemptionDate) ?? 0;
          return a - b;
        },
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-600 whitespace-nowrap">
            {row.original.redemptionDate || "-"}
          </span>
        ),
      },
      {
        accessorKey: "redemptionBy",
        header: "Redemption By",
        cell: ({ row }) => (
          <span className="text-xs text-slate-700 whitespace-nowrap">
            {row.original.redemptionBy || "-"}
          </span>
        ),
      },
      {
        id: "action",
        header: "Action",
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => (
          <ActionMenu item={row.original} onView={handleViewRedemption} />
        ),
      },
    ],
    [handleViewRedemption]
  );

  const filterPanelContent = (
    <FilterGrid className="text-xs">
      <div>
        <label
          htmlFor="redemption-filter-uhid"
          className="block text-xs font-semibold text-slate-700 mb-1.5"
        >
          UHID No
        </label>
        <input
          id="redemption-filter-uhid"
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
          htmlFor="redemption-filter-bill"
          className="block text-xs font-semibold text-slate-700 mb-1.5"
        >
          Bill No
        </label>
        <input
          id="redemption-filter-bill"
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
          htmlFor="redemption-filter-patient"
          className="block text-xs font-semibold text-slate-700 mb-1.5"
        >
          Patient Name
        </label>
        <input
          id="redemption-filter-patient"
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
          htmlFor="redemption-filter-survey"
          className="block text-xs font-semibold text-slate-700 mb-1.5"
        >
          Survey Name
        </label>
        <select
          id="redemption-filter-survey"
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
          id="redemption-filter-start-date"
          value={draftFilters.startDate}
          onChange={(val) => {
            setDraftFilters((prev) => ({ ...prev, startDate: val }));
            setDateError(
              validateRedemptionDateRange(val, draftFilters.endDate)
            );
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
          id="redemption-filter-end-date"
          value={draftFilters.endDate}
          onChange={(val) => {
            setDraftFilters((prev) => ({ ...prev, endDate: val }));
            setDateError(
              validateRedemptionDateRange(draftFilters.startDate, val)
            );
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
              <Barcode className="w-5 h-5 text-blue-600" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
                Redemption
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                View and manage survey redemption records
              </p>
            </div>
          </div>

          {/* Right: Coupon Code (CanteenStaff) + Show/Hide Columns, Search & Action Toolbar */}
          <div className="flex flex-wrap items-center gap-2.5 w-full min-w-0 xl:w-auto xl:justify-end">
            {isCanteenStaff && (
              <button
                type="button"
                onClick={() => {
                  setCouponCode("");
                  setCouponError("");
                  setIsCouponModalOpen(true);
                }}
                className="h-9 px-3.5 rounded-lg bg-[#047457] hover:bg-[#036048] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs transition cursor-pointer shrink-0"
              >
                <QrCode className="w-4 h-4" />
                <span>Coupon Code</span>
              </button>
            )}
            <TableToolbarActions
              columns={columns}
              columnVisibility={columnVisibility}
              onColumnVisibilityChange={setColumnVisibility}
              searchValue={search}
              onSearchChange={setSearch}
              searchDelay={0}
              searchPlaceholder="Search UHID / Bill No / Patient / Survey / Status / By"
              searchAllowClear
              isFilterOpen={isFilterPanelOpen}
              onOpenFilter={handleOpenFilterPanel}
              onCloseFilter={handleCloseFilterPanel}
              onApplyFilters={handleApplyFilters}
              onClearFilters={handleResetFilters}
              filterPanelTitle="Filter Redemptions"
              filterPanelContent={filterPanelContent}
              hasActiveFilters={hasActiveFilters}
              activeFilterCount={activeFilterCount}
              onExport={handleExport}
              exportTitle="Export Redemptions CSV"
              onPrint={() => window.print()}
              showFilterAction={true}
            />
          </div>
        </div>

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
              onClick={() => void loadRedemptions()}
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
              ? "Loading redemption records..."
              : debouncedSearch || hasActiveFilters
              ? "No redemptions match your search or filter criteria."
              : "No redemption records found."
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
              pageSizeOptions={REDEMPTION_PAGE_SIZES}
            />
          </div>
        )}
      </section>

      <CustomPanel
        isOpen={detailLoader.isOpen}
        onClose={detailLoader.close}
        title="Redemption Details"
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
          sectionTitle="Redemption Details"
          subtitle={detailLoader.data?.uhidNo}
          isLoading={detailLoader.isLoading}
          error={detailLoader.error}
          isEmpty={!detailLoader.data}
          emptyMessage="No redemption details found for the selected record."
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
                  label: "Patient Name",
                  value: detailLoader.data.patientName,
                },
                {
                  label: "Survey Name",
                  value: detailLoader.data.surveyName,
                },
                {
                  label: "Redemption",
                  value: detailLoader.data.redemption,
                  badgeVariant:
                    isRedeemedStatus(detailLoader.data.redemption)
                      ? "success"
                      : "warning",
                },
                {
                  label: "Redemption Date",
                  value: detailLoader.data.redemptionDate,
                  mono: true,
                },
                {
                  label: "Redemption By",
                  value: detailLoader.data.redemptionBy,
                },
              ]
              : []
          }
        />
      </CustomPanel>

      <CustomPanel
        isOpen={isCouponModalOpen}
        onClose={() => {
          if (!isSubmittingCoupon) setIsCouponModalOpen(false);
        }}
        title="Patient Redemption"
        width="440px"
      >
        <form onSubmit={handleCouponSubmit} noValidate className="space-y-4">
          <div>
            <label
              htmlFor="redemption-coupon-code"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Coupon Code <span className="text-red-500">*</span>
            </label>
            <input
              id="redemption-coupon-code"
              type="text"
              maxLength={10}
              value={couponCode}
              onChange={(e) => {
                setCouponCode(e.target.value);
                if (couponError) setCouponError("");
              }}
              placeholder="Enter Coupon Code"
              autoComplete="off"
              className={`w-full h-9 px-3 text-xs sm:text-sm text-slate-800 bg-white border rounded-lg focus:outline-none focus:ring-1 transition ${
                couponError
                  ? "border-red-500 focus:ring-red-500 focus:border-red-500"
                  : "border-slate-300 focus:ring-[#047457] focus:border-[#047457]"
              }`}
            />
            {couponError && (
              <p className="text-[11px] text-rose-600 mt-1 font-medium">
                {couponError}
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={isSubmittingCoupon}
              onClick={() => setIsCouponModalOpen(false)}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition cursor-pointer"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={isSubmittingCoupon}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#047457] hover:bg-[#036048] disabled:opacity-60 rounded-lg inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              {isSubmittingCoupon && (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              )}
              <span>{isSubmittingCoupon ? "Submitting..." : "Submit"}</span>
            </button>
          </div>
        </form>
      </CustomPanel>
    </>
  );
};

export default RedemptionTable;
