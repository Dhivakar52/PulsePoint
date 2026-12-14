import React, { useCallback, useMemo, useState } from "react";
import type { ColumnDef, VisibilityState } from "@tanstack/react-table";
import { Users } from "lucide-react";
import { ActionMenu } from "@/common/ActionMenu";
import { CustomPanel } from "@/common/CustomPanel";
import { DataTable } from "@/common/Datatable";
import { FilterGrid } from "@/common/FilterGrid";
import { Pagination } from "@/common/Pagination";
import { TableToolbarActions } from "@/common/TableToolbarActions";
import { RecordDetailPanelContent } from "@/components/shared/RecordDetailPanelContent";
import { DatePicker } from "@/components/ui/date-picker";
import { toast } from "@/components/ui/sonner";
import { useDebouncedSearch } from "@/hooks/useDebouncedSearch";
import { useRecordDetailLoader } from "@/hooks/useRecordDetailLoader";
import { fetchInviteRecordById } from "@/lib/recordDetailHelpers";
import { exportToCsv } from "@/lib/utils";
import {
  EMPTY_INVITE_FILTERS,
  INVITE_RECORDS,
  SURVEY_NAME_OPTIONS,
  filterInviteRecords,
  normalizeInviteDayTime,
  validateInviteDateRange,
  type InviteFilterValues,
  type InviteRecord,
} from "@/mocks/invite.mock";

const INVITE_PAGE_SIZES = [5, 10, 20, 30];

const InviteTable: React.FC = () => {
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
  const detailLoader = useRecordDetailLoader<InviteRecord, string>(
    fetchInviteRecordById
  );

  const handleViewInvite = useCallback(
    (record: InviteRecord) => {
      detailLoader.openById(record.inviteId);
    },
    [detailLoader]
  );

  const resetPage = useCallback(() => setCurrentPage(1), []);
  const debouncedSearch = useDebouncedSearch(search, resetPage, 150);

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
      uhidNo: draftFilters.uhidNo.trim(),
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

  const filteredRecords = useMemo(
    () => filterInviteRecords(INVITE_RECORDS, debouncedSearch, appliedFilters),
    [debouncedSearch, appliedFilters]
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
          value={draftFilters.uhidNo}
          onChange={(e) =>
            setDraftFilters((prev) => ({ ...prev, uhidNo: e.target.value }))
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
          {SURVEY_NAME_OPTIONS.map((option) => (
            <option key={option} value={option}>
              {option}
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

        {/* Reused DataTable Component */}
        <DataTable
          columns={columns}
          data={paginatedRecords}
          columnVisibility={columnVisibility}
          onColumnVisibilityChange={setColumnVisibility}
          stickyColumns={false}
          emptyMessage={
            debouncedSearch || hasActiveFilters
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
