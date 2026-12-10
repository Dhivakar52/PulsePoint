import React, { useCallback, useMemo, useState } from "react";
import type { ColumnDef, VisibilityState } from "@tanstack/react-table";
import { Eye, Mail } from "lucide-react";
import { CustomPanel } from "@/common/CustomPanel";
import { DataTable } from "@/common/Datatable";
import { Pagination } from "@/common/Pagination";
import { TableToolbarActions } from "@/common/TableToolbarActions";
import { toast } from "@/components/ui/sonner";
import { useDebouncedSearch } from "@/hooks/useDebouncedSearch";
import { exportToCsv } from "@/lib/utils";
import {
  INBOX_RECORDS,
  filterInboxRecords,
  type InboxRecord,
} from "@/mocks/inbox.mock";

const INBOX_PAGE_SIZES = [5, 10, 20, 30];

const InboxTable: React.FC = () => {
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});
  const [selectedNotification, setSelectedNotification] =
    useState<InboxRecord | null>(null);

  const resetPage = useCallback(() => setCurrentPage(1), []);
  const debouncedSearch = useDebouncedSearch(search, resetPage, 150);

  const filteredRecords = useMemo(
    () => filterInboxRecords(INBOX_RECORDS, debouncedSearch),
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
      "Ticket No": r.ticketNo,
      Message: r.message,
      "Notification Content": r.notificationContent,
    }));
    exportToCsv(exportData, "inbox-notifications.csv");
    toast.success("Inbox records exported to CSV successfully.");
  };

  const handleViewNotification = useCallback((record: InboxRecord) => {
    setSelectedNotification(record);
  }, []);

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
        cell: ({ row }) => (
          <span
            className="text-xs text-slate-600 block max-w-md truncate"
            title={row.original.notificationContent}
          >
            {row.original.notificationContent}
          </span>
        ),
      },
      {
        id: "action",
        header: "Action",
        enableSorting: false,
        cell: ({ row }) => (
          <button
            type="button"
            onClick={() => handleViewNotification(row.original)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium text-blue-600 hover:text-blue-700 hover:bg-blue-50 transition cursor-pointer whitespace-nowrap"
            aria-label={`View notification for ${row.original.ticketNo}`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>View</span>
          </button>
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
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100/60 shadow-xs">
              <Mail className="w-5 h-5 text-blue-600" />
            </div>
            <div>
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

        <DataTable
          columns={columns}
          data={paginatedRecords}
          columnVisibility={columnVisibility}
          onColumnVisibilityChange={setColumnVisibility}
          stickyColumns={false}
          emptyMessage="No matching records found"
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
              pageSizeOptions={INBOX_PAGE_SIZES}
            />
          </div>
        )}
      </section>

      <CustomPanel
        isOpen={Boolean(selectedNotification)}
        onClose={() => setSelectedNotification(null)}
        title="Notification Details"
        width="520px"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setSelectedNotification(null)}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition cursor-pointer"
            >
              Close
            </button>
          </div>
        }
      >
        {selectedNotification && (
          <div className="space-y-4">
            <div className="border border-slate-200 rounded-lg bg-slate-50/70 p-4 space-y-3 text-xs">
              <div>
                <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Ticket No
                </span>
                <span className="font-mono font-semibold text-slate-900 mt-0.5 block">
                  {selectedNotification.ticketNo}
                </span>
              </div>
              <div>
                <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Message
                </span>
                <p className="font-medium text-slate-900 mt-0.5">
                  {selectedNotification.message}
                </p>
              </div>
              <div>
                <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Notification Content
                </span>
                <p className="text-slate-700 leading-relaxed mt-0.5">
                  {selectedNotification.notificationContent}
                </p>
              </div>
            </div>
          </div>
        )}
      </CustomPanel>
    </>
  );
};

export default InboxTable;
