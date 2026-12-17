import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ColumnDef, VisibilityState } from "@tanstack/react-table";
import {
  AlertCircle,
  Check,
  ChevronDown,
  ListChecks,
  Loader2,
  Pencil,
  RefreshCw,
  Save,
  X,
} from "lucide-react";
import { isCancel } from "axios";
import { ActionMenu } from "@/common/ActionMenu";
import { ShowHideColumns } from "@/common/Column";
import { CustomPanel } from "@/common/CustomPanel";
import { DataTable } from "@/common/Datatable";
import { Pagination } from "@/common/Pagination";
import { TableSearch } from "@/common/TableSearch";
import { toast } from "@/components/ui/sonner";
import { DEFAULT_TENANT_ID } from "@/constants/requestActionConstants";
import { useDebouncedSearch } from "@/hooks/useDebouncedSearch";
import type { SurveyConfigurationRecord } from "@/mocks/surveyConfiguration.mock";
import {
  extractApiTotalCount,
  fetchPatientStatusMaster,
  fetchSurveyConfigList,
  updateSurveyConfig,
  type SurveyConfigApiRecord,
  type SurveyConfigurationStatusState,
  type UpdateSurveyConfigPayload,
} from "@/services/servicesApi";
import { useAuthStore } from "@/store/useAuthStore";

const SURVEY_PAGE_SIZES = [5, 10, 20, 30];

interface TenantOption {
  id: number;
  name: string;
}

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

const mapSurveyConfigApiRecord = (
  item: SurveyConfigApiRecord,
  index: number
): SurveyConfigurationRecord => ({
  id: String(item.SurveyID ?? item.SurveySparrowID ?? index),
  surveyId: item.SurveyID != null ? Number(item.SurveyID) : undefined,
  tenantId: item.TenantID != null ? Number(item.TenantID) : undefined,
  surveySparrowId: String(item.SurveySparrowID ?? "").trim(),
  surveyName: String(item.SurveyName ?? "").trim(),
  surveyShortName: String(item.SurveyShortName ?? "").trim(),
  department: String(item.TenantName ?? "").trim(),
  surveyUrl: String(item.SurveyURL ?? "").trim(),
  activeStatus: Boolean(item.Active),
  isResponse: Boolean(item.IsResponse),
  isTicket: Boolean(item.IsTicketCreation),
});

const SurveyConfigurationTable: React.FC = () => {
  const storeTenantId = useAuthStore((state) => state.tenantId);
  const authUserId = useAuthStore((state) => state.userId) ?? 1;
  const tenantId =
    storeTenantId != null && Number.isInteger(storeTenantId) && storeTenantId > 0
      ? storeTenantId
      : DEFAULT_TENANT_ID;

  const [surveys, setSurveys] = useState<SurveyConfigurationRecord[]>([]);
  const [totalRecords, setTotalRecords] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [tenantOptions, setTenantOptions] = useState<TenantOption[]>([]);

  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});

  const [editingSurvey, setEditingSurvey] =
    useState<SurveyConfigurationRecord | null>(null);
  const [draftShortName, setDraftShortName] = useState("");
  const [draftTenantId, setDraftTenantId] = useState<number>(0);
  const [draftSurveyUrl, setDraftSurveyUrl] = useState("");
  const [draftStatus, setDraftStatus] =
    useState<SurveyConfigurationStatusState>(DEFAULT_DRAFT_STATUS);
  const [isSaving, setIsSaving] = useState(false);

  const listAbortRef = useRef<AbortController | null>(null);

  const resetPage = useCallback(() => setCurrentPage(1), []);
  const debouncedSearch = useDebouncedSearch(search, resetPage, 300);

  // Load Tenant dropdown options (mapped to Department column)
  useEffect(() => {
    const controller = new AbortController();

    const loadTenants = async () => {
      try {
        const master = await fetchPatientStatusMaster(
          {
            tenantId,
            userflag: 1,
            ticketCatId: 0,
            recordType: 1,
            referenceId: 0,
          },
          controller.signal
        );
        if (controller.signal.aborted) return;

        const tenants = (master.LoadTenants ?? [])
          .filter((item) => item.Id && item.Id !== "0" && item.Value)
          .map((item) => ({
            id: Number(item.Id),
            name: item.Value.trim(),
          }))
          .filter((item) => Number.isInteger(item.id) && item.id > 0);
        setTenantOptions(tenants);
      } catch (error) {
        if (isCancel(error) || controller.signal.aborted) return;
        console.error("Failed to load survey configuration tenants:", error);
      }
    };

    void loadTenants();
    return () => controller.abort();
  }, [tenantId]);

  const loadSurveys = useCallback(async () => {
    listAbortRef.current?.abort();
    const controller = new AbortController();
    listAbortRef.current = controller;

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const apiRows = await fetchSurveyConfigList(
        {
          tenantId,
          searchText: debouncedSearch.trim() || undefined,
          pageNo: currentPage,
          recordCount: pageSize,
        },
        controller.signal
      );

      if (controller.signal.aborted) return;

      const mapped = apiRows.map(mapSurveyConfigApiRecord);
      const total = extractApiTotalCount(apiRows, mapped.length);

      setSurveys(mapped);
      setTotalRecords(total);
    } catch (error) {
      if (isCancel(error) || controller.signal.aborted) return;
      const msg =
        error instanceof Error && error.message.trim()
          ? error.message
          : "Unable to load survey configurations.";
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      if (!controller.signal.aborted) {
        setIsLoading(false);
      }
    }
  }, [tenantId, debouncedSearch, currentPage, pageSize]);

  useEffect(() => {
    void loadSurveys();
    return () => {
      listAbortRef.current?.abort();
    };
  }, [loadSurveys]);

  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const selectedRecords = useMemo(
    () => surveys.filter((row) => Boolean(selectedIds[row.id])),
    [surveys, selectedIds]
  );

  const allVisibleSelected = useMemo(
    () =>
      surveys.length > 0 && surveys.every((row) => Boolean(selectedIds[row.id])),
    [surveys, selectedIds]
  );

  const handleToggleSelectAll = useCallback(() => {
    setSelectedIds((prev) => {
      const next = { ...prev };
      const shouldSelect = !surveys.every((row) => Boolean(prev[row.id]));
      surveys.forEach((row) => {
        next[row.id] = shouldSelect;
      });
      return next;
    });
  }, [surveys]);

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

  const handleDepartmentChange = useCallback(
    (id: string, nextTenantId: number) => {
      const matched = tenantOptions.find((t) => t.id === nextTenantId);
      setSurveys((prev) =>
        prev.map((row) =>
          row.id === id
            ? {
                ...row,
                tenantId: nextTenantId,
                department: matched?.name ?? row.department,
              }
            : row
        )
      );
    },
    [tenantOptions]
  );

  const handleOpenEdit = useCallback((record: SurveyConfigurationRecord) => {
    setEditingSurvey(record);
    setDraftShortName(record.surveyShortName);
    setDraftTenantId(record.tenantId ?? 0);
    setDraftSurveyUrl(record.surveyUrl);
    setDraftStatus({
      activeStatus: record.activeStatus,
      isResponse: record.isResponse,
      isTicket: record.isResponse ? record.isTicket : false,
    });
  }, []);

  const handleCloseEditPanel = useCallback(() => {
    if (isSaving) return;
    setEditingSurvey(null);
  }, [isSaving]);

  const handleToggleDraftField = useCallback(
    (field: keyof SurveyConfigurationStatusState) => {
      setDraftStatus((prev) => {
        const nextVal = !prev[field];
        if (field === "isResponse" && !nextVal) {
          return {
            ...prev,
            isResponse: false,
            isTicket: false,
          };
        }
        return {
          ...prev,
          [field]: nextVal,
        };
      });
    },
    []
  );

  const toUpdatePayload = useCallback(
    (
      record: SurveyConfigurationRecord,
      overrides?: Partial<SurveyConfigurationRecord>
    ): UpdateSurveyConfigPayload => {
      const merged = { ...record, ...overrides };
      const isResponse = Boolean(merged.isResponse);
      return {
        SurveyID: merged.surveyId,
        SurveySparrowID: merged.surveySparrowId,
        SurveyName: merged.surveyName,
        SurveyShortName: merged.surveyShortName.trim(),
        TenantID: merged.tenantId ?? tenantId,
        SurveyURL: merged.surveyUrl.trim(),
        Active: Boolean(merged.activeStatus),
        IsResponse: isResponse,
        IsTicketCreation: isResponse ? Boolean(merged.isTicket) : false,
        UpdatedBy: authUserId,
      };
    },
    [authUserId, tenantId]
  );

  const handleSaveEdit = useCallback(async () => {
    if (!editingSurvey || isSaving) return;

    setIsSaving(true);
    try {
      const payload = toUpdatePayload(editingSurvey, {
        surveyShortName: draftShortName,
        tenantId: draftTenantId || editingSurvey.tenantId,
        surveyUrl: draftSurveyUrl,
        activeStatus: draftStatus.activeStatus,
        isResponse: draftStatus.isResponse,
        isTicket: draftStatus.isTicket,
      });

      const res = await updateSurveyConfig([payload]);
      if (res <= 0) {
        throw new Error("Unable to update survey configuration.");
      }

      setEditingSurvey(null);
      toast.success(
        `${editingSurvey.surveyName} configuration updated successfully.`
      );
      void loadSurveys();
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unable to update survey configuration.";
      toast.error(message);
    } finally {
      setIsSaving(false);
    }
  }, [
    draftShortName,
    draftTenantId,
    draftSurveyUrl,
    draftStatus,
    editingSurvey,
    isSaving,
    loadSurveys,
    toUpdatePayload,
  ]);

  const handleSaveSelected = useCallback(async () => {
    if (selectedRecords.length === 0 || isSaving) return;

    setIsSaving(true);
    try {
      const payloads = selectedRecords.map((row) => toUpdatePayload(row));
      const res = await updateSurveyConfig(payloads);
      if (res <= 0) {
        throw new Error("Unable to update selected survey configurations.");
      }

      setSelectedIds({});
      toast.success(
        `Updated ${payloads.length} survey configuration${payloads.length > 1 ? "s" : ""} successfully.`
      );
      void loadSurveys();
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unable to update survey configurations.";
      toast.error(message);
    } finally {
      setIsSaving(false);
    }
  }, [isSaving, loadSurveys, selectedRecords, toUpdatePayload]);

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
        cell: ({ row }) => {
          const currentTenantId = row.original.tenantId ?? 0;
          const hasMatchingOption = tenantOptions.some(
            (t) => t.id === currentTenantId
          );
          return (
            <div className="relative w-full min-w-[165px]">
              <select
                value={currentTenantId || ""}
                onChange={(e) =>
                  handleDepartmentChange(
                    row.original.id,
                    Number(e.target.value)
                  )
                }
                aria-label={`Department for ${row.original.surveyName}`}
                className="h-8 w-full appearance-none rounded-lg border border-slate-200 bg-white pl-2.5 pr-7 text-xs text-slate-800 cursor-pointer focus:border-[#047457] focus:outline-none focus:ring-1 focus:ring-[#047457]"
              >
                {!hasMatchingOption && row.original.department && (
                  <option value={currentTenantId || ""}>
                    {row.original.department}
                  </option>
                )}
                {tenantOptions.map((dept) => (
                  <option key={dept.id} value={dept.id}>
                    {dept.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            </div>
          );
        },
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
      handleDepartmentChange,
      handleFieldChange,
      handleOpenEdit,
      handleToggleSelect,
      handleToggleSelectAll,
      selectedIds,
      tenantOptions,
    ]
  );

  return (
    <section className="card bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
      {/* Top Header */}
      <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0 xl:shrink-0">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100/60 shadow-xs">
            <ListChecks className="w-5 h-5 text-blue-600" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
              Survey Configuration
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full min-w-0 xl:w-auto xl:justify-end">
          {selectedRecords.length > 0 && (
            <button
              type="button"
              onClick={() => void handleSaveSelected()}
              disabled={isSaving}
              className="h-9 px-3.5 inline-flex items-center gap-1.5 rounded-lg bg-[#047457] hover:bg-[#066a4e] text-white text-xs font-semibold shadow-xs transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isSaving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              <span>Save Selected ({selectedRecords.length})</span>
            </button>
          )}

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

      {errorMessage && (
        <div
          role="alert"
          className="mx-4 sm:mx-5 mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 flex items-center justify-between gap-3"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </span>
          <button
            type="button"
            onClick={() => void loadSurveys()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer transition shrink-0"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Retry</span>
          </button>
        </div>
      )}

      <div className="relative">
        <DataTable
          columns={columns}
          data={surveys}
          isLoading={isLoading}
          columnVisibility={columnVisibility}
          onColumnVisibilityChange={setColumnVisibility}
          stickyColumns={false}
          emptyMessage={
            isLoading
              ? "Loading survey configurations..."
              : "No Data Available In Table"
          }
          tableClassName="tbl"
          headerClassName="bg-[#0B132B]"
          headCellClassName="text-xs font-semibold text-white tracking-normal py-3.5 px-4"
          cellClassName="py-3.5 px-4 text-xs border-b border-slate-100"
          rowClassName="hover:bg-slate-50/80 transition"
        />
      </div>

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

              <div className="space-y-3 text-xs">
                <div className="flex items-start justify-between gap-4">
                  <span className="font-medium text-slate-500 shrink-0">
                    Survey Name
                  </span>
                  <span className="font-semibold text-slate-800 text-right">
                    {editingSurvey.surveyName}
                  </span>
                </div>

                <div>
                  <label
                    htmlFor="edit-survey-short-name"
                    className="block text-[11px] font-medium text-slate-600 mb-1"
                  >
                    Short Name
                  </label>
                  <input
                    id="edit-survey-short-name"
                    type="text"
                    value={draftShortName}
                    disabled={isSaving}
                    onChange={(e) => setDraftShortName(e.target.value)}
                    className="w-full h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-[#047457] focus:outline-none focus:ring-1 focus:ring-[#047457]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-survey-department"
                    className="block text-[11px] font-medium text-slate-600 mb-1"
                  >
                    Department
                  </label>
                  <select
                    id="edit-survey-department"
                    value={draftTenantId || ""}
                    disabled={isSaving}
                    onChange={(e) => setDraftTenantId(Number(e.target.value))}
                    className="w-full h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-[#047457] focus:outline-none focus:ring-1 focus:ring-[#047457]"
                  >
                    {!tenantOptions.some((t) => t.id === draftTenantId) &&
                      editingSurvey.department && (
                        <option value={draftTenantId || ""}>
                          {editingSurvey.department}
                        </option>
                      )}
                    {tenantOptions.map((dept) => (
                      <option key={dept.id} value={dept.id}>
                        {dept.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="edit-survey-url"
                    className="block text-[11px] font-medium text-slate-600 mb-1"
                  >
                    Survey URL
                  </label>
                  <input
                    id="edit-survey-url"
                    type="text"
                    value={draftSurveyUrl}
                    disabled={isSaving}
                    onChange={(e) => setDraftSurveyUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-[#047457] focus:outline-none focus:ring-1 focus:ring-[#047457]"
                  />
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
                  const isTicketDisabled =
                    key === "isTicket" && !draftStatus.isResponse;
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
                          {isTicketDisabled
                            ? "Enable Is Response first"
                            : isEnabled
                              ? "Enabled"
                              : "Disabled"}
                        </p>
                      </div>
                      <SurveyToggleSwitch
                        checked={isEnabled}
                        onChange={() => handleToggleDraftField(key)}
                        ariaLabel={`Toggle ${label}`}
                        disabled={isSaving || isTicketDisabled}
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
