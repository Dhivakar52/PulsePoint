import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { isCancel } from "axios";
import type { ColumnDef, VisibilityState } from "@tanstack/react-table";
import { Bell, Check, CheckCheck, Eye } from "lucide-react";
import {
  fetchNotificationLog,
  getNotificationTargetPath,
  isApiMutationFailure,
  normalizeServerPageRows,
  parseParticipantRoleId,
  saveNotificationRead,
} from "@/services/servicesApi";
import { useDebouncedSearch } from "@/hooks/useDebouncedSearch";
import type { SystemNotification } from "@/mocks/notifications.mock";
import { DataTable } from "@/common/Datatable";
import { Pagination } from "@/common/Pagination";
import { TableToolbarActions } from "@/common/TableToolbarActions";
import { ActionMenu } from "@/common/ActionMenu";
import { toast } from "@/components/ui/sonner";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { getStatusConfig } from "@/config/status.config";
import { useAuthStore } from "@/store/useAuthStore";

type NotificationApiRecord = Record<string, unknown>;

const getNotificationValue = (
  record: NotificationApiRecord,
  ...keys: string[]
): unknown => {
  const entries = Object.entries(record);
  for (const wantedKey of keys) {
    const lowerWanted = wantedKey.toLowerCase();
    const match = entries.find(
      ([key, value]) =>
        key.toLowerCase() === lowerWanted &&
        value !== undefined &&
        value !== null &&
        (typeof value !== "string" || value.trim() !== "")
    );
    if (match) return match[1];
  }
  return undefined;
};

const getNotificationRecords = (data: unknown): NotificationApiRecord[] => {
  let value = data;
  for (let depth = 0; depth < 6; depth += 1) {
    if (typeof value === "string") {
      try {
        value = JSON.parse(value) as unknown;
        continue;
      } catch {
        return [];
      }
    }
    if (Array.isArray(value)) {
      const objects = value.filter(
        (item): item is NotificationApiRecord =>
          typeof item === "object" && item !== null && !Array.isArray(item)
      );
      if (
        objects.length === 1 &&
        getNotificationValue(objects[0], "NotificationID") === undefined
      ) {
        const nestedKey = Object.keys(objects[0]).find((key) =>
          ["notificationlog", "notifications", "data", "result", "items"].includes(
            key.toLowerCase()
          )
        );
        if (nestedKey) {
          value = objects[0][nestedKey];
          continue;
        }
      }
      return objects;
    }
    if (!value || typeof value !== "object") return [];

    const record = value as NotificationApiRecord;
    const wrapperKey = Object.keys(record).find((key) =>
      ["notificationlog", "notifications", "data", "result", "items"].includes(
        key.toLowerCase()
      )
    );
    if (wrapperKey) {
      value = record[wrapperKey];
      continue;
    }
    return getNotificationValue(record, "NotificationID") !== undefined ? [record] : [];
  }
  return [];
};

const extractNotificationTotalCount = (
  rawResponse: unknown,
  records: NotificationApiRecord[]
): number => {
  for (const record of records) {
    const rawTotal = getNotificationValue(
      record,
      "TotalRowCount",
      "TotalCount"
    );
    if (rawTotal !== undefined) {
      const parsed = Number(rawTotal);
      if (Number.isFinite(parsed) && parsed >= 0) {
        return Math.floor(parsed);
      }
    }
  }

  if (rawResponse && typeof rawResponse === "object" && !Array.isArray(rawResponse)) {
    const rawTotal = getNotificationValue(
      rawResponse as NotificationApiRecord,
      "TotalRowCount",
      "TotalCount"
    );
    if (rawTotal !== undefined) {
      const parsed = Number(rawTotal);
      if (Number.isFinite(parsed) && parsed >= 0) {
        return Math.floor(parsed);
      }
    }
  }

  return 0;
};

const mapNotification = (record: NotificationApiRecord): SystemNotification | null => {
  const notificationID = Number(getNotificationValue(record, "NotificationID"));
  if (!Number.isInteger(notificationID) || notificationID <= 0) return null;

  const title = String(getNotificationValue(record, "Title") ?? "").trim();
  const rawStatus = getNotificationValue(record, "Status");
  const statusDisplay =
    typeof rawStatus === "string" && rawStatus.trim() !== ""
      ? rawStatus.trim()
      : "—";
  const rawIsRead = getNotificationValue(record, "IsRead");
  const isReadStr = String(rawIsRead ?? "").trim().toLowerCase();
  const rawRequestID = Number(getNotificationValue(record, "RequestID"));
  const validRequestId =
    Number.isInteger(rawRequestID) && rawRequestID > 0
      ? String(rawRequestID)
      : undefined;
  const requestParticipantRoleId = parseParticipantRoleId(
    getNotificationValue(record, "RequestParticipantRoleID")
  );
  const rawParticipantRole = getNotificationValue(record, "RequestParticipantRole");
  const timeDisplay = String(
    getNotificationValue(record, "TimeAgo", "CreatedAt") ?? ""
  ).trim();

  return {
    id: String(notificationID),
    title,
    type: statusDisplay,
    message: String(getNotificationValue(record, "NotificationContent") ?? ""),
    time: timeDisplay,
    read:
      rawIsRead === true ||
      rawIsRead === 1 ||
      isReadStr === "yes" ||
      isReadStr === "true" ||
      isReadStr === "1",
    requestId: validRequestId,
    requestParticipantRoleId,
    requestParticipantRole:
      typeof rawParticipantRole === "string" && rawParticipantRole.trim() !== ""
        ? rawParticipantRole.trim()
        : undefined,
  };
};

const isSuccessfulReadResponse = (response: unknown): boolean => {
  if (typeof response === "boolean") return response;
  if (typeof response === "number") return Number.isInteger(response) && response > 0;
  if (typeof response === "string") {
    const trimmed = response.trim();
    if (/^-?\d+$/.test(trimmed)) return Number(trimmed) > 0;
    if (trimmed.toLowerCase() === "true") return true;
    return !isApiMutationFailure(response);
  }
  if (response && typeof response === "object") {
    return !isApiMutationFailure(response);
  }
  return false;
};

interface TruncatedNotificationMessageProps {
  message: string;
  isUnread: boolean;
  title?: string;
  type?: string;
}

const TruncatedNotificationMessage: React.FC<TruncatedNotificationMessageProps> = ({
  message,
  isUnread,
  title,
  type,
}) => {
  const [open, setOpen] = useState(false);
  const textRef = React.useRef<HTMLParagraphElement>(null);
  const [isOverflowing, setIsOverflowing] = useState(false);

  const checkOverflow = () => {
    const el = textRef.current;
    if (el) {
      setIsOverflowing(el.scrollWidth > el.clientWidth + 1);
    }
  };

  useEffect(() => {
    checkOverflow();
  }, [message]);

  return (
    <div className="max-w-md lg:max-w-xl py-0.5">
      <Popover open={open && isOverflowing} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <p
            ref={textRef}
            onMouseEnter={() => {
              checkOverflow();
              setOpen(true);
            }}
            onMouseLeave={() => setOpen(false)}
            onFocus={() => {
              checkOverflow();
              setOpen(true);
            }}
            onBlur={() => setOpen(false)}
            tabIndex={0}
            title={isOverflowing ? message : undefined}
            className={`truncate block text-xs sm:text-sm leading-normal cursor-pointer outline-none transition-colors ${isUnread ? "font-semibold text-slate-900" : "text-slate-700"
              }`}
          >
            {message}
          </p>
        </PopoverTrigger>
        {isOverflowing && (
          <PopoverContent
            side="top"
            align="start"
            sideOffset={4}
            className="z-50 max-w-lg rounded-xl bg-slate-900 text-white text-xs p-3 shadow-xl border border-slate-700 leading-relaxed break-words"
            onMouseEnter={() => setOpen(true)}
            onMouseLeave={() => setOpen(false)}
          >
            <p className="font-medium text-slate-100">{message}</p>
          </PopoverContent>
        )}
      </Popover>
      {title && title !== type && (
        <p className="text-[11px] text-slate-400 mt-0.5 truncate">{title}</p>
      )}
    </div>
  );
};

export const NotificationTable: React.FC = () => {
  const navigate = useNavigate();
  const userID = useAuthStore((state) => state.userId);
  const [notifications, setNotifications] = useState<SystemNotification[]>([]);
  const [totalRowCount, setTotalRowCount] = useState<number>(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [search, setSearch] = useState<string>("");
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});
  const [reloadTick, setReloadTick] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isMarkingRead, setIsMarkingRead] = useState(false);
  const fetchSeqRef = useRef(0);
  const markReadLockRef = useRef(false);
  const resetPage = useCallback(() => setCurrentPage(1), []);
  const debouncedSearch = useDebouncedSearch(search, resetPage, 250);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const fetchSeq = ++fetchSeqRef.current;

    const loadNotifications = async () => {
      setIsLoading(true);
      setLoadError(null);
      if (!userID || !Number.isInteger(Number(userID)) || Number(userID) <= 0) {
        setNotifications([]);
        setTotalRowCount(0);
        setLoadError("Unable to load notifications: logged-in user ID is missing.");
        setIsLoading(false);
        toast.error("Unable to load notifications: logged-in user ID is missing.");
        return;
      }

      try {
        const isUnRead = filter === "all";
        const response = await fetchNotificationLog(
          userID,
          {
            IsUnRead: isUnRead,
            pageNo: currentPage,
            recordCount: pageSize,
            ...(debouncedSearch ? { searchText: debouncedSearch } : {}),
          },
          controller.signal
        );
        if (cancelled || fetchSeq !== fetchSeqRef.current) return;

        const rawRecords = getNotificationRecords(response);
        if (rawRecords.length === 0 && currentPage > 1) {
          setCurrentPage(1);
          return;
        }

        const parsedTotal = extractNotificationTotalCount(response, rawRecords);
        const mappedNotifications = rawRecords
          .map((record) => mapNotification(record))
          .filter((item): item is SystemNotification => item !== null);
        const loadedNotifications = normalizeServerPageRows(
          mappedNotifications,
          currentPage,
          pageSize
        );

        setNotifications(loadedNotifications);
        setTotalRowCount(
          parsedTotal > 0 ? parsedTotal : mappedNotifications.length
        );
      } catch (error) {
        if (cancelled || isCancel(error) || fetchSeq !== fetchSeqRef.current) {
          return;
        }
        console.error("Fetch Notifications Error:", error);
        setNotifications([]);
        setTotalRowCount(0);
        setLoadError("Unable to load notifications.");
        toast.error("Unable to load notifications.");
      } finally {
        if (!cancelled && fetchSeq === fetchSeqRef.current) {
          setIsLoading(false);
        }
      }
    };

    void loadNotifications();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [filter, userID, currentPage, pageSize, debouncedSearch, reloadTick]);

  // Reset to page 1 whenever filter changes; ignore re-selecting the active filter
  const handleFilterChange = (newFilter: "all" | "unread") => {
    if (newFilter === filter) return;
    setFilter(newFilter);
    setCurrentPage(1);
  };

  const unreadOnPage = notifications.filter((n) => !n.read).length;
  const unreadCount = filter === "unread" ? totalRowCount : unreadOnPage;

  const handleMarkAsRead = useCallback(async (id?: string) => {
    const notificationID = Number(id);
    if (!Number.isInteger(notificationID) || notificationID <= 0) return;
    if (markReadLockRef.current) return;

    markReadLockRef.current = true;
    setIsMarkingRead(true);
    try {
      const result = await saveNotificationRead(userID ?? undefined, [notificationID]);
      if (!isSuccessfulReadResponse(result)) {
        throw new Error("The notification could not be marked as read.");
      }
      setNotifications((current) => filter === "unread"
        ? current.filter((notification) => notification.id !== id)
        : current.map((notification) => notification.id === id
          ? { ...notification, read: true }
          : notification)
      );
      if (filter === "unread") {
        setTotalRowCount((prev) => Math.max(0, prev - 1));
        setReloadTick((tick) => tick + 1);
      }
      window.dispatchEvent(new CustomEvent("easyapprove_notifications_updated"));
      toast.success("Notification marked as read.");
    } catch (error) {
      console.error("Mark Notification Read Error:", error);
      toast.error(error instanceof Error ? error.message : "The notification could not be marked as read.");
    } finally {
      markReadLockRef.current = false;
      setIsMarkingRead(false);
    }
  }, [filter, userID]);

  const handleMarkAllAsRead = async () => {
    if (markReadLockRef.current) return;
    const notificationIDs = Array.from(
      new Set(
        notifications
          .filter((notification) => !notification.read)
          .map((notification) => Number(notification.id))
          .filter((notificationID) => Number.isInteger(notificationID) && notificationID > 0)
      )
    );
    if (notificationIDs.length === 0) return;

    markReadLockRef.current = true;
    setIsMarkingRead(true);
    try {
      const result = await saveNotificationRead(userID ?? undefined, notificationIDs);
      if (!isSuccessfulReadResponse(result)) {
        throw new Error("Notifications could not be marked as read.");
      }
      setNotifications((current) => filter === "unread"
        ? []
        : current.map((notification) => ({ ...notification, read: true }))
      );
      if (filter === "unread") {
        setTotalRowCount((prev) => Math.max(0, prev - notificationIDs.length));
        setReloadTick((tick) => tick + 1);
      }
      window.dispatchEvent(new CustomEvent("easyapprove_notifications_updated"));
      toast.success("All notifications marked as read.");
    } catch (error) {
      console.error("Mark All Notifications Read Error:", error);
      toast.error(error instanceof Error ? error.message : "Notifications could not be marked as read.");
    } finally {
      markReadLockRef.current = false;
      setIsMarkingRead(false);
    }
  };

  const handleViewDetails = useCallback((notif: SystemNotification) => {
    const targetPath = getNotificationTargetPath(
      notif.requestId,
      notif.requestParticipantRoleId
    );
    if (!targetPath) {
      toast.info("Unable to open linked request for this notification.");
      return;
    }

    navigate(targetPath);
  }, [navigate]);

  const effectiveTotalRecords = totalRowCount;
  const totalPages = Math.max(1, Math.ceil(effectiveTotalRecords / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  useEffect(() => {
    if (!isLoading && currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [isLoading, currentPage, totalPages]);

  const paginatedList = notifications;

  // Standardized columns matching required schema: Type, Message, Time (+ Actions)
  const columns = useMemo<ColumnDef<SystemNotification>[]>(
    () => [
      {
        accessorKey: "type",
        header: "Type",
        cell: ({ row }) => {
          const n = row.original;
          const statusText = n.type?.trim() || "—";

          if (statusText === "—") {
            return (
              <span className="text-xs font-medium text-slate-400 whitespace-nowrap">
                —
              </span>
            );
          }

          const cfg = getStatusConfig(statusText);
          return (
            <div className="flex items-center gap-2 whitespace-nowrap">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${cfg.badgeClass}`}
              >
                <i className={`${cfg.iconClass} text-[10px]`} />
                {statusText}
              </span>
            </div>
          );
        },
      },
      {
        accessorKey: "message",
        header: "Message",
        cell: ({ row }) => {
          const n = row.original;
          const isUnread = !n.read;
          return (
            <TruncatedNotificationMessage
              message={n.message}
              isUnread={isUnread}
              title={n.title}
              type={n.type}
            />
          );
        },
      },
      {
        accessorKey: "time",
        header: "Time",
        cell: ({ row }) => {
          const n = row.original;
          return (
            <span className="font-mono text-xs text-slate-500 whitespace-nowrap">
              {n.time || "Just now"}
            </span>
          );
        },
      },
      {
        id: "actions",
        header: "Actions",
        cell: ({ row }) => {
          const n = row.original;
          const isUnread = !n.read;

          const actions = [
            ...(n.requestId
              ? [
                {
                  label: "View Details",
                  icon: <Eye className="w-4 h-4 text-blue-600 mr-2" />,
                  onClick: () => handleViewDetails(n),
                },
              ]
              : []),
            ...(isUnread && n.id
              ? [
                {
                  label: "Mark Read",
                  icon: <Check className="w-4 h-4 text-emerald-600 mr-2" />,
                  variant: "success" as const,
                  onClick: () => handleMarkAsRead(n.id),
                },
              ]
              : []),
          ];

          if (actions.length === 0) return null;

          return (
            <div
              className="flex items-center justify-center w-full"
              onClick={(e) => e.stopPropagation()}
            >
              <ActionMenu item={n} actions={actions} />
            </div>
          );
        },
      },
    ],
    [handleViewDetails, handleMarkAsRead]
  );

  return (
    <div className="space-y-4">
      {/* Standard Card Container matching Approval List */}
      <section className="card bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        {/* Table Header Section matching standardized table toolbar */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
          {/* Left: Icon Badge + Filter Tabs */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100/60 shadow-xs">
              <Bell className="w-5 h-5 text-blue-600" />
            </div>
            {/* Filter Tabs matching HTML Prototype */}
            <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => handleFilterChange("all")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${filter === "all"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
                  }`}
              >
                All Notifications
              </button>
              <button
                type="button"
                onClick={() => handleFilterChange("unread")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${filter === "unread"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
                  }`}
              >
                <span>Unread</span>
                {unreadCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-emerald-600 text-white">
                    {unreadCount}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Right: Show/Hide Columns, Search & Read action */}
          <TableToolbarActions
            columns={columns}
            columnVisibility={columnVisibility}
            onColumnVisibilityChange={setColumnVisibility}
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search notifications..."
            searchAllowClear
            showFilterAction={false}
            showExportAction={false}
            showPrintAction={false}
            extraActions={
              <button
                type="button"
                onClick={handleMarkAllAsRead}
                disabled={unreadOnPage === 0 || isMarkingRead || isLoading}
                className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 transition cursor-pointer shadow-xs disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
              >
                <CheckCheck className="w-4 h-4 text-blue-600" />
                <span>Mark All as Read</span>
              </button>
            }
          />
        </div>

        {/* Error banner with retry when API fails */}
        {loadError && !isLoading && (
          <div className="mx-4 mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center justify-between gap-3">
            <span>{loadError}</span>
            <button
              type="button"
              onClick={() => setReloadTick((tick) => tick + 1)}
              className="px-3 py-1 rounded-lg bg-white border border-rose-200 text-rose-700 font-semibold hover:bg-rose-100 transition cursor-pointer shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {/* Standardized React DataTable Component */}
        <DataTable
          columns={columns}
          data={paginatedList}
          columnVisibility={columnVisibility}
          onColumnVisibilityChange={setColumnVisibility}
          isLoading={isLoading}
          skeletonRows={pageSize || 10}
          emptyMessage={loadError || "No notifications found in this view."}
          tableClassName="tbl"
          headerClassName="bg-[#0B132B]"
          headCellClassName="text-xs font-semibold text-white tracking-normal py-3.5 px-4"
          cellClassName="py-3.5 px-4 text-xs border-b border-slate-100"
          onRowClick={handleViewDetails}
          rowClassName={(row) =>
            !row.read
              ? "bg-blue-50/40 hover:bg-blue-50/60 transition"
              : "hover:bg-slate-50/80 transition"
          }
        />

        {/* Standardized React Pagination Component */}
        {effectiveTotalRecords > 0 && (
          <div className="p-4 border-t border-slate-100 bg-white">
            <Pagination
              currentPage={safeCurrentPage}
              pageSize={pageSize}
              totalRecords={effectiveTotalRecords}
              onPageChange={setCurrentPage}
              onPageSizeChange={(newSize) => {
                setPageSize(newSize);
                setCurrentPage(1);
              }}
              pageSizeOptions={[5, 10, 25, 50, 100]}
            />
          </div>
        )}
      </section>
    </div>
  );
};

export default NotificationTable;

