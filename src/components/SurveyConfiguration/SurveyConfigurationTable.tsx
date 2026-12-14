import React, { useCallback, useMemo, useState } from "react";
import type { ColumnDef, VisibilityState } from "@tanstack/react-table";
import { Check, ChevronDown, ListChecks, Pencil, X } from "lucide-react";
import { ActionMenu } from "@/common/ActionMenu";
import { ShowHideColumns } from "@/common/Column";
import { CustomPanel } from "@/common/CustomPanel";
import { DataTable } from "@/common/Datatable";
import { Pagination } from "@/common/Pagination";
import { TableSearch } from "@/common/TableSearch";
import { toast } from "@/components/ui/sonner";
import { useDebouncedSearch } from "@/hooks/useDebouncedSearch";
import {
  INITIAL_SURVEY_CONFIGURATIONS,
  SURVEY_DEPARTMENT_OPTIONS,
  filterSurveyConfigurationRecords,
  type SurveyConfigurationRecord,
} from "@/mocks/surveyConfiguration.mock";
import {
  applyPersistedSurveyConfigurationStatuses,
  updateSurveyConfigurationStatus,
  type SurveyConfigurationStatusState,
} from "@/services/servicesApi";

const SURVEY_PAGE_SIZES = [5, 10, 20, 30];

interface SurveyToggleSwitchProps {
  checked: boolean;
  onChange: () => void;
  ariaLabel: string;
  disabled?: boolean;
}

const SurveyToggleSwitch: React.FC<SurveyToggleSwitchProps> = ({
  checked,
  onChange,
  ariaLabel,
  disabled = false,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={ariaLabel}
    disabled={disabled}
    onClick={onChange}
    className={`relative inline-flex h-[22px] w-[42px] shrink-0 items-center rounded-full transition-colors duration-200 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#047457]/40 disabled:opacity-60 disabled:cursor-not-allowed ${
      checked ? "bg-[#047457]" : "bg-[#B8B5EE]"
    }`}
  >
    <span
      className={`inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform duration-200 ${
        checked ? "translate-x-[22px]" : "translate-x-[3px]"
      }`}
    />
  </button>
);

interface ConfigurationStatusIconProps {
  enabled: boolean;
  label: string;
}

const ConfigurationStatusIcon: React.FC<ConfigurationStatusIconProps> = ({
  enabled,
  label,
}) => (
  <span
    role="img"
    aria-label={`${label}: ${enabled ? "Enabled" : "Disabled"}`}
    className={`inline-flex h-6 w-6 items-center justify-center rounded-full border ${
      enabled
        ? "bg-emerald-50 text-emerald-600 border-emerald-200"
        : "bg-red-50 text-red-600 border-red-200"
    }`}
  >
    {enabled ? (
      <Check className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
    ) : (
      <X className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
    )}
  </span>
);

const DEFAULT_DRAFT_STATUS: SurveyConfigurationStatusState = {
  activeStatus: false,
  isResponse: false,
  isTicket: false,
};

const CONFIGURATION_STATUS_FIELDS: ReadonlyArray<{
  key: keyof SurveyConfigurationStatusState;
  label: string;
}> = [
  { key: "activeStatus", label: "Active Status" },
  { key: "isResponse", label: "Is Response" },
  { key: "isTicket", label: "Is Ticket" },
];

const SurveyConfigurationTable: React.FC = () => {
  const [surveys, setSurveys] = useState<SurveyConfigurationRecord[]>(() =>
    applyPersistedSurveyConfigurationStatuses(INITIAL_SURVEY_CONFIGURATIONS)
  );
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});
  const [editingSurvey, setEditingSurvey] =
    useState<SurveyConfigurationRecord | null>(null);
  const [draftStatus, setDraftStatus] =
    useState<SurveyConfigurationStatusState>(DEFAULT_DRAFT_STATUS);
  const [isSaving, setIsSaving] = useState(false);

  const resetPage = useCallback(() => setCurrentPage(1), []);
  const debouncedSearch = useDebouncedSearch(search, resetPage, 150);

  const filteredRecords = useMemo(
    () => filterSurveyConfigurationRecords(surveys, debouncedSearch),
    [surveys, debouncedSearch]
  );

  const totalRecords = filteredRecords.length;
  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const paginatedRecords = useMemo(() => {
    const startIndex = (safeCurrentPage - 1) * pageSize;
    return filteredRecords.slice(startIndex, startIndex + pageSize);
  }, [filteredRecords, safeCurrentPage, pageSize]);

  const allVisibleSelected = useMemo(
    () =>
      paginatedRecords.length > 0 &&
      paginatedRecords.every((row) => Boolean(selectedIds[row.id])),
    [paginatedRecords, selectedIds]
  );

  const handleToggleSelectAll = useCallback(() => {
    setSelectedIds((prev) => {
      const next = { ...prev };
      const shouldSelect = !paginatedRecords.every((row) =>
        Boolean(prev[row.id])
      );
      paginatedRecords.forEach((row) => {
        next[row.id] = shouldSelect;
      });
      return next;
    });
  }, [paginatedRecords]);

  const handleToggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  }, []);

  const handleFieldChange = useCallback(
    <K extends keyof SurveyConfigurationRecord>(
      id: string,
      field: K,
      value: SurveyConfigurationRecord[K]
    ) => {
      setSurveys((prev) =>
        prev.map((row) => (row.id === id ? { ...row, [field]: value } : row))
      );
    },
    []
  );

  const handleOpenEdit = useCallback((record: SurveyConfigurationRecord) => {
    setEditingSurvey(record);
    setDraftStatus({
      activeStatus: record.activeStatus,
      isResponse: record.isResponse,
      isTicket: record.isTicket,
    });
  }, []);

  const handleCloseEditPanel = useCallback(() => {
    if (isSaving) return;
    setEditingSurvey(null);
  }, [isSaving]);

  const handleToggleDraftField = useCallback(
    (field: keyof SurveyConfigurationStatusState) => {
      setDraftStatus((prev) => ({
        ...prev,
        [field]: !prev[field],
      }));
    },
    []
  );

  const handleSaveEdit = useCallback(async () => {
    if (!editingSurvey || isSaving) return;

    setIsSaving(true);
    try {
      const updated = await updateSurveyConfigurationStatus({
        id: editingSurvey.id,
        activeStatus: draftStatus.activeStatus,
        isResponse: draftStatus.isResponse,
        isTicket: draftStatus.isTicket,
      });

      setSurveys((prev) =>
        prev.map((row) =>
          row.id === updated.id
            ? {
                ...row,
                activeStatus: updated.activeStatus,
                isResponse: updated.isResponse,
                isTicket: updated.isTicket,
              }
            : row
        )
      );
      setEditingSurvey(null);
      toast.success(
        `${editingSurvey.surveyName} configuration updated successfully.`
      );
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unable to update survey configuration.";
      toast.error(message);
    } finally {
      setIsSaving(false);
    }
  }, [draftStatus, editingSurvey, isSaving]);

  const columns = useMemo<ColumnDef<SurveyConfigurationRecord>[]>(
    () => [
      {
        id: "select",
        header: () => (
          <input
            type="checkbox"
            checked={allVisibleSelected}
            onChange={handleToggleSelectAll}
            aria-label="Select all visible surveys"
            className="h-3.5 w-3.5 rounded border-slate-300 accent-[#08805e] cursor-pointer"
          />
        ),
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => (
          <input
            type="checkbox"
            checked={Boolean(selectedIds[row.original.id])}
            onChange={() => handleToggleSelect(row.original.id)}
            aria-label={`Select ${row.original.surveyName}`}
            className="h-3.5 w-3.5 rounded border-slate-300 accent-[#08805e] cursor-pointer"
          />
        ),
      },
      {
        accessorKey: "surveySparrowId",
        header: "Survey Sparrow ID",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-700 whitespace-nowrap">
            {row.original.surveySparrowId}
          </span>
        ),
      },
      {
        accessorKey: "surveyName",
        header: "Survey Name",
        cell: ({ row }) => (
          <span className="text-xs font-medium text-slate-800 whitespace-nowrap">
            {row.original.surveyName}
          </span>
        ),
      },
      {
        accessorKey: "surveyShortName",
        header: "Survey Short Name",
        cell: ({ row }) => (
          <input
            type="text"
            value={row.original.surveyShortName}
            onChange={(e) =>
              handleFieldChange(
                row.original.id,
                "surveyShortName",
                e.target.value
              )
            }
            aria-label={`Survey Short Name for ${row.original.surveyName}`}
            className="h-8 w-full min-w-[140px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-[#047457] focus:outline-none focus:ring-1 focus:ring-[#047457]"
          />
        ),
      },
      {
        accessorKey: "department",
        header: "Department",
        cell: ({ row }) => (
          <div className="relative w-full min-w-[165px]">
            <select
              value={row.original.department}
              onChange={(e) =>
                handleFieldChange(row.original.id, "department", e.target.value)
              }
              aria-label={`Department for ${row.original.surveyName}`}
              className="h-8 w-full appearance-none rounded-lg border border-slate-200 bg-white pl-2.5 pr-7 text-xs text-slate-800 cursor-pointer focus:border-[#047457] focus:outline-none focus:ring-1 focus:ring-[#047457]"
            >
              {SURVEY_DEPARTMENT_OPTIONS.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          </div>
        ),
      },
      {
        accessorKey: "surveyUrl",
        header: "Survey URL",
        cell: ({ row }) => (
          <input
            type="text"
            value={row.original.surveyUrl}
            onChange={(e) =>
              handleFieldChange(row.original.id, "surveyUrl", e.target.value)
            }
            aria-label={`Survey URL for ${row.original.surveyName}`}
            className="h-8 w-full min-w-[205px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-[#047457] focus:outline-none focus:ring-1 focus:ring-[#047457]"
          />
        ),
      },
      {
        accessorKey: "activeStatus",
        header: "Active Status",
        cell: ({ row }) => (
          <div className="flex items-center justify-center">
            <ConfigurationStatusIcon
              enabled={row.original.activeStatus}
              label="Active Status"
            />
          </div>
        ),
      },
      {
        accessorKey: "isResponse",
        header: "Is Response",
        cell: ({ row }) => (
          <div className="flex items-center justify-center">
            <ConfigurationStatusIcon
              enabled={row.original.isResponse}
              label="Is Response"
            />
          </div>
        ),
      },
      {
        accessorKey: "isTicket",
        header: "Is Ticket",
        cell: ({ row }) => (
          <div className="flex items-center justify-center">
            <ConfigurationStatusIcon
              enabled={row.original.isTicket}
              label="Is Ticket"
            />
          </div>
        ),
      },
      {
        id: "action",
        header: "Action",
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => (
          <ActionMenu
            item={row.original}
            actions={[
              {
                label: "Edit",
                icon: <Pencil className="w-4 h-4 text-blue-600" />,
                onClick: handleOpenEdit,
              },
            ]}
          />
        ),
      },
    ],
    [
      allVisibleSelected,
      handleFieldChange,
      handleOpenEdit,
      handleToggleSelect,
      handleToggleSelectAll,
      selectedIds,
    ]
  );

  return (
    <section className="card bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
      {/* Top Header matching Ticket layout */}
      <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0 xl:shrink-0">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100/60 shadow-xs">
            <ListChecks className="w-5 h-5 text-blue-600" />
          </div>
          <div className="min-w-0">
            {/* <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-1.5 text-xs text-slate-500 mb-0.5"
            >
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-1 hover:text-slate-800 transition-colors"
              >
                <Home className="h-3.5 w-3.5 text-slate-600" />
                <span>Home</span>
              </Link>
              <span className="text-slate-400">/</span>
              <span className="font-medium text-slate-700">
                Survey Configuration
              </span>
            </nav> */}
            <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
              Survey Configuration
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full min-w-0 xl:w-auto xl:justify-end">
          <ShowHideColumns
            columns={columns}
            columnVisibility={columnVisibility}
            onColumnVisibilityChange={setColumnVisibility}
            mandatoryColumns={["select"]}
          />

          <div className="w-full sm:w-60 md:w-64 min-w-0 flex-1 sm:flex-initial">
            <TableSearch
              value={search}
              onChange={setSearch}
              delay={0}
              placeholder="Search Survey ID / Name / Department / URL"
              allowClear
            />
          </div>
        </div>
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
            pageSizeOptions={SURVEY_PAGE_SIZES}
          />
        </div>
      )}

      <CustomPanel
        isOpen={Boolean(editingSurvey)}
        title="Edit Survey Configuration"
        onClose={handleCloseEditPanel}
        onCancel={handleCloseEditPanel}
        onSave={handleSaveEdit}
        saveLabel="Save"
        cancelLabel="Cancel"
        isLoading={isSaving}
        disableEscapeClose={isSaving}
        width="480px"
      >
        {editingSurvey && (
          <div className="space-y-5">
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
                <h4 className="text-sm font-semibold text-slate-900">
                  Survey Details
                </h4>
                <span className="font-mono text-xs text-slate-600 bg-white px-2 py-0.5 rounded-md border border-slate-200">
                  ID: {editingSurvey.surveySparrowId}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 text-xs">
                <div className="flex items-start justify-between gap-4">
                  <span className="font-medium text-slate-500 shrink-0">
                    Survey Name
                  </span>
                  <span className="font-semibold text-slate-800 text-right">
                    {editingSurvey.surveyName}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-4">
                  <span className="font-medium text-slate-500 shrink-0">
                    Short Name
                  </span>
                  <span className="text-slate-800 text-right">
                    {editingSurvey.surveyShortName || "-"}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-4">
                  <span className="font-medium text-slate-500 shrink-0">
                    Department
                  </span>
                  <span className="text-slate-800 text-right">
                    {editingSurvey.department || "-"}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-4">
                  <span className="font-medium text-slate-500 shrink-0">
                    Survey URL
                  </span>
                  <span className="text-slate-700 text-right break-all">
                    {editingSurvey.surveyUrl || "-"}
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="text-sm font-semibold text-slate-900">
                Configuration Status
              </h4>
              <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
                {CONFIGURATION_STATUS_FIELDS.map(({ key, label }) => {
                  const isEnabled = draftStatus[key];
                  return (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-4 p-4"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-800">
                          {label}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {isEnabled ? "Enabled" : "Disabled"}
                        </p>
                      </div>
                      <SurveyToggleSwitch
                        checked={isEnabled}
                        onChange={() => handleToggleDraftField(key)}
                        ariaLabel={`Toggle ${label}`}
                        disabled={isSaving}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </CustomPanel>
    </section>
  );
};

export default SurveyConfigurationTable;
