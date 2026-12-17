import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import type { ColumnDef, VisibilityState } from "@tanstack/react-table";
import { AlertCircle, Mail } from "lucide-react";
import { ActionMenu } from "@/common/ActionMenu";
import { CustomPanel } from "@/common/CustomPanel";
import { DataTable } from "@/common/Datatable";
import { Pagination } from "@/common/Pagination";
import { TableToolbarActions } from "@/common/TableToolbarActions";
import { RecordDetailPanelContent } from "@/components/shared/RecordDetailPanelContent";
import { Tooltip } from "@/components/ui/tooltip";
import {
  TicketRowDetailPanel,
  type DropdownIdValueOption,
} from "@/components/Ticket/TicketRowDetailPanel";
import { toast } from "@/components/ui/sonner";
import { DEFAULT_TENANT_ID } from "@/constants/requestActionConstants";
import { useDebouncedSearch } from "@/hooks/useDebouncedSearch";
import { useRecordDetailLoader } from "@/hooks/useRecordDetailLoader";
import { fetchInboxRecordById } from "@/lib/recordDetailHelpers";
import { buildTicketRecordFromInbox } from "@/lib/ticketHelpers";
import { exportToCsv } from "@/lib/utils";
import { type InboxRecord } from "@/mocks/inbox.mock";
import type { TicketRecord } from "@/mocks/ticket.mock";
import {
  extractApiTotalCount,
  fetchPatientStatusMaster,
  fetchPulsePointNotifications,
  updatePulsePointNotificationRead,
  type PulsePointNotificationApiRecord,
} from "@/services/servicesApi";
import { useAuthStore } from "@/store/useAuthStore";

const INBOX_PAGE_SIZES = [5, 10, 20, 30];

const cleanDisplayText = (value: unknown, fallback = "-"): string => {
  if (value === null || value === undefined) return fallback;
  const text = String(value).trim();
  if (!text || text === "null") return fallback;
  return text;
};

const mapNotificationApiRecord = (
  dto: PulsePointNotificationApiRecord,
  index: number,
  pageNo: number,
  pageSize: number
): InboxRecord => ({
  sNo: (pageNo - 1) * pageSize + index + 1,
  ticketNo:
    dto.PatientTicketID !== null &&
    dto.PatientTicketID !== undefined &&
    dto.PatientTicketID > 0
      ? String(dto.PatientTicketID)
      : "-",
  message: cleanDisplayText(dto.Title),
  notificationContent: cleanDisplayText(dto.NotificationContent),
  notificationId: dto.NotificationID ?? undefined,
  notificationAt: cleanDisplayText(dto.NotificationAt),
  isRead: Boolean(dto.IsRead),
  patientSurveyId: dto.PatientSurveyID ?? undefined,
  patientTicketId: dto.PatientTicketID ?? undefined,
});

const InboxTable: React.FC = () => {
  const authUserId = useAuthStore((state) => state.userId);
  const storeTenantId = useAuthStore((state) => state.tenantId);
  const tenantId =
    storeTenantId != null && Number.isInteger(storeTenantId) && storeTenantId > 0
      ? storeTenantId
      : DEFAULT_TENANT_ID;
  const validUserId =
    authUserId != null && Number.isInteger(authUserId) && authUserId > 0
      ? authUserId
      : null;

  const [records, setRecords] = useState<InboxRecord[]>([]);
  const [totalRecords, setTotalRecords] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const listAbortRef = useRef<AbortController | null>(null);

  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});

  const loadDetailById = useCallback(
    (recordKey: string) => fetchInboxRecordById(recordKey, records),
    [records]
  );

  const detailLoader = useRecordDetailLoader<InboxRecord, string>(
    loadDetailById
  );

  // Ticket Edit modal state (opened in My Tickets mode when clicking a row)
  const [selectedRowTicket, setSelectedRowTicket] = useState<TicketRecord | null>(
    null
  );
  const [editStatusOptions, setEditStatusOptions] = useState<
    DropdownIdValueOption[]
  >([]);
  const [priorityOptions, setPriorityOptions] = useState<DropdownIdValueOption[]>(
    [
      { id: "9", name: "Medium" },
      { id: "10", name: "High" },
      { id: "11", name: "Low" },
    ]
  );
  const [tenantOptions, setTenantOptions] = useState<DropdownIdValueOption[]>([]);
  const [userOptions, setUserOptions] = useState<DropdownIdValueOption[]>([]);

  useEffect(() => {
    const controller = new AbortController();

    const loadMaster = async () => {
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

        const allStatuses = (master.PatientStatus ?? [])
          .filter((item) => item.Id && item.Id !== "0" && item.Value)
          .map((item) => ({
            id: item.Id.trim(),
            name: item.Value.trim(),
          }));
        setEditStatusOptions(allStatuses.filter((s) => s.id !== "10"));

        const priorities = (master.PatientPriority ?? [])
          .filter((item) => item.Id && item.Id !== "0" && item.Value)
          .map((item) => ({ id: item.Id.trim(), name: item.Value.trim() }));
        if (priorities.length > 0) setPriorityOptions(priorities);

        setTenantOptions(
          (master.LoadTenants ?? [])
            .filter((item) => item.Id && item.Id !== "0" && item.Value)
            .map((item) => ({ id: item.Id.trim(), name: item.Value.trim() }))
        );

        setUserOptions(
          (master.Users ?? [])
            .filter((item) => item.Id && item.Id !== "0" && item.Value)
            .map((item) => ({ id: item.Id.trim(), name: item.Value.trim() }))
        );
      } catch (error) {
        if (axios.isCancel(error) || controller.signal.aborted) return;
        console.error("Failed to load inbox ticket master dropdowns:", error);
      }
    };

    void loadMaster();
    return () => controller.abort();
  }, [tenantId]);

  const resetPage = useCallback(() => setCurrentPage(1), []);
  const debouncedSearch = useDebouncedSearch(search, resetPage, 300);

  const loadInbox = useCallback(async () => {
    if (!validUserId) {
      setRecords([]);
      setTotalRecords(0);
      setIsLoading(false);
      return;
    }

    listAbortRef.current?.abort();
    const controller = new AbortController();
    listAbortRef.current = controller;

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const apiRows = await fetchPulsePointNotifications(
        {
          userId: validUserId,
          searchText: debouncedSearch.trim() || undefined,
          pageNo: currentPage,
          recordCount: pageSize,
        },
        controller.signal
      );

      if (controller.signal.aborted) return;

      const mapped = apiRows.map((row, idx) =>
        mapNotificationApiRecord(row, idx, currentPage, pageSize)
      );
      const total = extractApiTotalCount(apiRows, mapped.length);

      setRecords(mapped);
      setTotalRecords(total);
    } catch (err) {
      if (axios.isCancel(err) || controller.signal.aborted) return;

      let msg = "Unable to load inbox notifications.";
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
  }, [validUserId, debouncedSearch, currentPage, pageSize]);

  useEffect(() => {
    void loadInbox();
    return () => {
      listAbortRef.current?.abort();
    };
  }, [loadInbox]);

  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const handleExport = () => {
    const exportData = records.map((r) => ({
      "S.No": r.sNo,
      "Ticket No": r.ticketNo,
      Message: r.message,
      "Notification Content": r.notificationContent,
    }));
    exportToCsv(exportData, "inbox-notifications.csv");
    toast.success("Inbox records exported to CSV successfully.");
  };

  const markNotificationReadIfNeeded = useCallback(
    (record: InboxRecord) => {
      if (
        !record.isRead &&
        record.notificationId !== undefined &&
        record.notificationId > 0 &&
        validUserId
      ) {
        void updatePulsePointNotificationRead({
          channelId: 2,
          referenceLogId: record.notificationId,
          updatedBy: validUserId,
        })
          .then(() => {
            setRecords((prev) =>
              prev.map((item) =>
                item.notificationId === record.notificationId
                  ? { ...item, isRead: true }
                  : item
              )
            );
            window.dispatchEvent(new Event("pulsepoint_notifications_updated"));
          })
          .catch(() => undefined);
      }
    },
    [validUserId]
  );

  const handleOpenInboxTicket = useCallback(
    (record: InboxRecord) => {
      const ticketRecord = buildTicketRecordFromInbox(record, tenantId);
      if (!ticketRecord) {
        toast.info("No ticket linked to this notification.");
        return;
      }

      setSelectedRowTicket(ticketRecord);
      markNotificationReadIfNeeded(record);
    },
    [tenantId, markNotificationReadIfNeeded]
  );

  const handleViewNotification = useCallback(
    (record: InboxRecord) => {
      const lookupKey =
        record.notificationId !== undefined
          ? String(record.notificationId)
          : String(record.sNo);
      detailLoader.openById(lookupKey);
      markNotificationReadIfNeeded(record);
    },
    [detailLoader, markNotificationReadIfNeeded]
  );

  const columns = useMemo<ColumnDef<InboxRecord>[]>(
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
        accessorKey: "ticketNo",
        header: "Ticket No",
        cell: ({ row }) => (
          <span className="font-mono text-xs font-medium text-slate-800 whitespace-nowrap">
            {row.original.ticketNo}
          </span>
        ),
      },
      {
        accessorKey: "message",
        header: "Message",
        cell: ({ row }) => (
          <span className="text-xs font-medium text-slate-800 whitespace-nowrap">
            {row.original.message}
          </span>
        ),
      },
      {
        accessorKey: "notificationContent",
        header: "Notification Content",
        cell: ({ row }) => {
          const text = row.original.notificationContent;
          return (
            <Tooltip
              content={text}
              disabled={!text || text === "-"}
              triggerClassName="max-w-full align-middle"
            >
              <span className="text-xs text-slate-600 block max-w-md truncate">
                {text}
              </span>
            </Tooltip>
          );
        },
      },
      {
        id: "action",
        header: "Action",
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => (
          <ActionMenu
            item={row.original}
            onView={handleViewNotification}
          />
        ),
      },
    ],
    [handleViewNotification]
  );

  return (
    <>
      <section className="card bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        {/* Top Header matching My Request reference layout */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0 xl:shrink-0">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100/60 shadow-xs">
              <Mail className="w-5 h-5 text-blue-600" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
                Inbox
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                View ticket messages and notification updates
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
            searchPlaceholder="Search Ticket No / Message / Content"
            searchAllowClear
            showFilterAction={false}
            onExport={handleExport}
            exportTitle="Export Inbox CSV"
            onPrint={() => window.print()}
          />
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
              onClick={() => void loadInbox()}
              disabled={isLoading}
              className="px-3 py-1.5 rounded-lg border border-red-300 bg-white hover:bg-red-50 text-xs font-semibold text-red-700 cursor-pointer self-start sm:self-auto shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        <DataTable
          columns={columns}
          data={records}
          isLoading={isLoading}
          onRowClick={handleOpenInboxTicket}
          columnVisibility={columnVisibility}
          onColumnVisibilityChange={setColumnVisibility}
          stickyColumns={false}
          emptyMessage={
            isLoading
              ? "Loading inbox notifications..."
              : debouncedSearch.trim()
              ? "No matching records found"
              : "No notifications found"
          }
          tableClassName="tbl"
          headerClassName="bg-[#0B132B]"
          headCellClassName="text-xs font-semibold text-white tracking-normal py-3.5 px-4"
          cellClassName="py-3.5 px-4 text-xs border-b border-slate-100"
          rowClassName="hover:bg-slate-50/80 transition cursor-pointer"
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
              pageSizeOptions={INBOX_PAGE_SIZES}
            />
          </div>
        )}
      </section>

      {/* Notification Details Panel (opened via Action -> View) */}
      <CustomPanel
        isOpen={detailLoader.isOpen}
        onClose={detailLoader.close}
        title="Notification Details"
        width="520px"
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
          sectionTitle="Notification Details"
          subtitle={detailLoader.data?.ticketNo}
          isLoading={detailLoader.isLoading}
          error={detailLoader.error}
          isEmpty={!detailLoader.data}
          emptyMessage="No notification details found for this ticket."
          onRetry={detailLoader.retry}
          fields={
            detailLoader.data
              ? [
                  {
                    label: "S.No",
                    value: detailLoader.data.sNo,
                    mono: true,
                  },
                  {
                    label: "Ticket No",
                    value: detailLoader.data.ticketNo,
                    mono: true,
                  },
                  ...(detailLoader.data.notificationAt &&
                  detailLoader.data.notificationAt !== "-"
                    ? [
                        {
                          label: "Notification At",
                          value: detailLoader.data.notificationAt,
                          mono: true,
                        },
                      ]
                    : []),
                  ...(typeof detailLoader.data.isRead === "boolean"
                    ? [
                        {
                          label: "Status",
                          value: detailLoader.data.isRead ? "Read" : "Unread",
                        },
                      ]
                    : []),
                  {
                    label: "Message",
                    value: detailLoader.data.message,
                    fullWidth: true,
                  },
                  {
                    label: "Notification Content",
                    value: detailLoader.data.notificationContent,
                    fullWidth: true,
                  },
                ]
              : []
          }
        />
      </CustomPanel>

      {/* Ticket Edit / View Response / Track History Panel (opened via row click) */}
      <TicketRowDetailPanel
        ticket={selectedRowTicket}
        ticketType="My Tickets"
        priorityOptions={priorityOptions}
        statusOptions={editStatusOptions}
        tenantOptions={tenantOptions}
        userOptions={userOptions}
        onClose={() => setSelectedRowTicket(null)}
        onSaveTicket={() => {
          void loadInbox();
        }}
      />
    </>
  );
};

export default InboxTable;
