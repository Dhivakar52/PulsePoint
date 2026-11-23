import React, { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import type { ColumnDef } from "@tanstack/react-table";
import { Bell, Check, CheckCheck, Eye } from "lucide-react";
import { fetchNotificationLog, saveNotificationRead } from "@/services/servicesApi";
import type { SystemNotification } from "@/mocks/notifications.mock";
import { DataTable } from "@/common/Datatable";
import { Pagination } from "@/common/Pagination";
import { TableSearch } from "@/common/TableSearch";
import { ActionMenu } from "@/common/ActionMenu";
import { toast } from "@/components/ui/sonner";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { getStatusConfig } from "@/config/status.config";
import { useAuthStore } from "@/store/useAuthStore";

type NotificationApiRecord = Record<string, unknown>;

const getNotificationValue = (record: NotificationApiRecord, ...keys: string[]): unknown => {
  const wanted = new Set(keys.map((key) => key.toLowerCase()));
  return Object.entries(record).find(([key, value]) =>
    wanted.has(key.toLowerCase()) && value !== undefined && value !== null
  )?.[1];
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
      return value.filter(
        (item): item is NotificationApiRecord =>
          typeof item === "object" && item !== null && !Array.isArray(item)
      );
    }
    if (!value || typeof value !== "object") return [];

    const record = value as NotificationApiRecord;
    const wrapperKey = Object.keys(record).find((key) =>
      ["notificationlog", "data", "result", "items"].includes(key.toLowerCase())
    );
    if (wrapperKey) {
      value = record[wrapperKey];
      continue;
    }
    return getNotificationValue(record, "NotificationID") !== undefined ? [record] : [];
  }
  return [];
};

const mapNotification = (record: NotificationApiRecord): SystemNotification | null => {
  const notificationID = Number(getNotificationValue(record, "NotificationID"));
  if (!Number.isInteger(notificationID) || notificationID <= 0) return null;

  const title = String(getNotificationValue(record, "Title") ?? "Notification");
  const isRead = String(getNotificationValue(record, "IsRead") ?? "").toLowerCase();
  const requestID = getNotificationValue(record, "RequestID");
  return {
    id: String(notificationID),
    title,
    type: title,
    message: String(getNotificationValue(record, "NotificationContent") ?? ""),
    time: String(getNotificationValue(record, "TimeAgo", "CreatedAt") ?? ""),
    read: isRead === "yes" || isRead === "true" || isRead === "1",
    requestId: requestID === undefined ? undefined : String(requestID),
  };
};

const isSuccessfulReadResponse = (response: unknown): boolean => {
  if (typeof response === "number") return Number.isInteger(response) && response > 0;
  if (typeof response === "string" && /^\d+$/.test(response.trim())) {
    return Number(response) > 0;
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
            className={`truncate block text-xs sm:text-sm leading-normal cursor-default outline-none transition-colors ${
              isUnread ? "font-semibold text-slate-900" : "text-slate-700"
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
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [search, setSearch] = useState<string>("");
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const loadNotifications = async () => {
      setIsLoading(true);
      if (!userID || !Number.isInteger(Number(userID)) || Number(userID) <= 0) {
        setNotifications([]);
        setIsLoading(false);
        toast.error("Unable to load notifications: logged-in user ID is missing.");
        return;
      }

      try {
        const response = await fetchNotificationLog(userID, {
          isUnRead: filter === "all",
        });
        const notificationsByID = new Map<string, SystemNotification>();
        getNotificationRecords(response).forEach((record) => {
          const notification = mapNotification(record);
          if (notification?.id) notificationsByID.set(notification.id, notification);
        });
        const loadedNotifications = [...notificationsByID.values()]
          .sort((a, b) => Number(b.id) - Number(a.id));

        if (!cancelled) setNotifications(loadedNotifications);
      } catch (error) {
        console.error("Fetch Notifications Error:", error);
        if (!cancelled) {
          setNotifications([]);
          toast.error("Unable to load notifications.");
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    void loadNotifications();
    return () => {
      cancelled = true;
    };
  }, [filter, userID]);

  // Reset to page 1 whenever filter or search changes
  const handleFilterChange = (newFilter: "all" | "unread") => {
    setFilter(newFilter);
    setCurrentPage(1);
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleMarkAsRead = async (id?: string) => {
    const notificationID = Number(id);
    if (!Number.isInteger(notificationID) || notificationID <= 0) return;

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
      window.dispatchEvent(new CustomEvent("easyapprove_notifications_updated"));
      toast.success("Notification marked as read.");
    } catch (error) {
      console.error("Mark Notification Read Error:", error);
      toast.error(error instanceof Error ? error.message : "The notification could not be marked as read.");
    }
  };

  const handleMarkAllAsRead = async () => {
    const notificationIDs = notifications
      .filter((notification) => !notification.read)
      .map((notification) => Number(notification.id))
      .filter((notificationID) => Number.isInteger(notificationID) && notificationID > 0);
    if (notificationIDs.length === 0) return;

    try {
      const result = await saveNotificationRead(userID ?? undefined, notificationIDs);
      if (!isSuccessfulReadResponse(result)) {
        throw new Error("Notifications could not be marked as read.");
      }
      setNotifications((current) => filter === "unread"
        ? []
        : current.map((notification) => ({ ...notification, read: true }))
      );
      window.dispatchEvent(new CustomEvent("easyapprove_notifications_updated"));
      toast.success("All notifications marked as read.");
    } catch (error) {
      console.error("Mark All Notifications Read Error:", error);
      toast.error(error instanceof Error ? error.message : "Notifications could not be marked as read.");
    }
  };

  const handleViewDetails = (notif: SystemNotification) => {
    const reqId = notif.requestId;
    if (!reqId) {
      toast.info("No linked request found for this notification.");
      return;
    }

    const isApprovalRelated =
      notif.type?.toLowerCase().includes("approval required") ||
      notif.type?.toLowerCase().includes("referral request") ||
      notif.title?.toLowerCase().includes("approval") ||
      notif.title?.toLowerCase().includes("delegated") ||
      notif.title?.toLowerCase().includes("clarification needed");

    try {
      sessionStorage.setItem(
        "ea_nav_source",
        JSON.stringify({
          page: "notifications",
          label: "Notifications",
          url: "/notifications",
        })
      );
    } catch { }

    if (isApprovalRelated) {
      navigate(`/approvals/${reqId}`);
    } else {
      navigate(`/my-request/${reqId}`);
    }
  };

  // Filter list by tab and search query
  const filteredList = useMemo(() => {
    const base = filter === "unread" ? notifications.filter((n) => !n.read) : notifications;
    if (!search.trim()) return base;
    const q = search.trim().toLowerCase();
    return base.filter(
      (n) =>
        (n.type && n.type.toLowerCase().includes(q)) ||
        (n.title && n.title.toLowerCase().includes(q)) ||
        (n.message && n.message.toLowerCase().includes(q)) ||
        (n.time && n.time.toLowerCase().includes(q))
    );
  }, [notifications, filter, search]);

  const totalPages = Math.max(1, Math.ceil(filteredList.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const paginatedList = useMemo(() => {
    return filteredList.slice(
      (safeCurrentPage - 1) * pageSize,
      safeCurrentPage * pageSize
    );
  }, [filteredList, safeCurrentPage, pageSize]);

  // Standardized columns matching required schema: Type, Message, Time (+ Actions)
  const columns = useMemo<ColumnDef<SystemNotification>[]>(
    () => [
      {
        accessorKey: "type",
        header: "Type",
        cell: ({ row }) => {
          const n = row.original;
          const isUnread = !n.read;
          const typeText = n.type || n.title || "Notification";
          const cfg = getStatusConfig(typeText);
          const displayType = cfg.key === "approved" ? "Approved" : typeText;

          return (
            <div className="flex items-center gap-2 whitespace-nowrap">
              {isUnread && (
                <span
                  className="w-2 h-2 rounded-full bg-blue-600 shrink-0"
                  title="Unread notification"
                />
              )}
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${cfg.badgeClass}`}
              >
                <i className={`${cfg.iconClass} text-[10px]`} />
                {displayType}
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
            <div className="flex items-center justify-center w-full">
              <ActionMenu item={n} actions={actions} />
            </div>
          );
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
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
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  filter === "all"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                All Notifications
              </button>
              <button
                type="button"
                onClick={() => handleFilterChange("unread")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                  filter === "unread"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <span>Unread</span>
                {unreadCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-blue-600 text-white">
                    {unreadCount}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Right: Read action and search */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <button
              type="button"
              onClick={handleMarkAllAsRead}
              disabled={unreadCount === 0}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 transition cursor-pointer shadow-2xs disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <CheckCheck className="w-4 h-4 text-blue-600" />
              <span>Mark All as Read</span>
            </button>
            <div className="w-full sm:w-64 md:w-72">
              <TableSearch
                value={search}
                onChange={(val) => {
                  setSearch(val);
                  setCurrentPage(1);
                }}
                placeholder="Search notifications..."
                allowClear
              />
            </div>
          </div>
        </div>

        {/* Standardized React DataTable Component */}
        <DataTable
          columns={columns}
          data={paginatedList}
          isLoading={isLoading}
          skeletonRows={pageSize || 10}
          emptyMessage="No notifications found in this view."
          tableClassName="tbl"
          headerClassName="bg-[#0B132B]"
          headCellClassName="text-xs font-semibold text-white tracking-normal py-3.5 px-4"
          cellClassName="py-3.5 px-4 text-xs border-b border-slate-100"
          rowClassName={(row) =>
            !row.read
              ? "bg-blue-50/40 hover:bg-blue-50/60 transition"
              : "hover:bg-slate-50/80 transition"
          }
        />

        {/* Standardized React Pagination Component */}
        {filteredList.length > 0 && (
          <div className="p-4 border-t border-slate-100 bg-white">
            <Pagination
              currentPage={safeCurrentPage}
              pageSize={pageSize}
              totalRecords={filteredList.length}
              onPageChange={setCurrentPage}
              onPageSizeChange={(newSize) => {
                setPageSize(newSize);
                setCurrentPage(1);
              }}
              pageSizeOptions={[10, 25, 50, 100]}
            />
          </div>
        )}
      </section>
    </div>
  );
};

export default NotificationTable;

