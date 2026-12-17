import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import {
  Bell,
  Mail,
  PanelLeft,
  ChevronDown,
  LogOut,
  Loader2,
} from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import CustomPanel from '../common/CustomPanel';
import HeaderEmailPreview, { type EmailPreviewRecord } from './HeaderEmailPreview';
import {
  extractApiTotalCount,
  fetchPulsePointNotifications,
  updatePulsePointNotificationRead,
  type PulsePointNotificationApiRecord,
} from '../services/servicesApi';
import { getNameInitials } from '../lib/utils';
import { useAuthStore } from '../store/useAuthStore';

export interface HeaderProps {
  onToggleSidebar?: () => void;
  onMobileMenuToggle?: () => void;
  breadcrumbItems?: {
    label: string;
    href?: string;
  }[];
}

const PAGE_TITLES: Record<string, string> = {
  home: 'Dashboard',
  dashboard: 'Dashboard',
  inbox: 'Inbox',
  invite: 'Invite',
  ticket: 'Ticket',
  redemption: 'Redemption',
  'survey-response': 'Survey Response',
  'search-patient': 'SearchPatient',
  users: 'Users',
  'survey-configuration': 'Survey Configuration',
  notifications: 'Notifications & Audit Alerts',
  'create-request': 'Create Request',
  create: 'Create Request',
  'my-nominations': 'My Requests',
  'my-request': 'My Requests',
  'my-requests': 'My Requests',
  'profile-card': 'Profile Card',
  profile: 'User Profile & Preferences',
};

export const Header: React.FC<HeaderProps> = ({
  onToggleSidebar,
  onMobileMenuToggle,
}) => {
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const [isEmailPreviewOpen, setIsEmailPreviewOpen] = useState(false);
  const [selectedEmailPreview, setSelectedEmailPreview] = useState<EmailPreviewRecord | null>(null);
  const [emailRefreshKey, setEmailRefreshKey] = useState(0);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<PulsePointNotificationApiRecord[]>([]);
  const [isLoadingNotifications, setIsLoadingNotifications] = useState(false);
  const [notificationError, setNotificationError] = useState<string | null>(null);

  const profileRef = useRef<HTMLDivElement>(null);
  const notifAbortRef = useRef<AbortController | null>(null);
  const location = useLocation();
  const navigate = useNavigate();

  const userId = useAuthStore((state) => state.userId);
  const userRole = useAuthStore((state) => state.userRole);
  const userEmail = useAuthStore((state) => state.userEmail) || (userRole ? `${userRole}@srmtech.com` : 'user@srmtech.com');
  const userName = useAuthStore((state) => state.userName);
  const logout = useAuthStore((state) => state.logout);

  const loadNotifications = useCallback(async (showLoading = false) => {
    if (!userId || Number(userId) <= 0) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }

    notifAbortRef.current?.abort();
    const controller = new AbortController();
    notifAbortRef.current = controller;

    if (showLoading) setIsLoadingNotifications(true);
    setNotificationError(null);

    try {
      const records = await fetchPulsePointNotifications(
        {
          userId: Number(userId),
          isRead: false,
          pageNo: 1,
          recordCount: 50,
        },
        controller.signal
      );

      if (controller.signal.aborted) return;

      setNotifications(records);
      const unread = records.filter((r) => !r.IsRead).length;
      const totalUnread = extractApiTotalCount(records, unread);
      setUnreadCount(unread > 0 ? totalUnread : 0);
    } catch (err) {
      if (axios.isCancel(err) || controller.signal.aborted) return;
      console.error('Failed to load notifications:', err);
      setNotificationError('Unable to load notifications.');
    } finally {
      if (notifAbortRef.current === controller && showLoading) {
        setIsLoadingNotifications(false);
      }
    }
  }, [userId]);

  useEffect(() => {
    void loadNotifications(false);
    const handleUpdate = () => {
      void loadNotifications(false);
    };
    window.addEventListener('pulsepoint_notifications_updated', handleUpdate);
    return () => {
      notifAbortRef.current?.abort();
      window.removeEventListener('pulsepoint_notifications_updated', handleUpdate);
    };
  }, [loadNotifications]);

  // Close profile dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (profileRef.current && !profileRef.current.contains(target)) {
        setIsProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleLogout = () => {
    logout();
    setIsProfileOpen(false);
    navigate('/', { replace: true, state: null });
  };

  const handleSidebarClick = () => {
    if (window.innerWidth < 1024) {
      onMobileMenuToggle?.();
    } else {
      onToggleSidebar?.();
    }
  };

  const getUserDisplayName = () => {
    if (userName) return userName;
    if (userRole === 'admin') return 'System Administrator';
    if (userRole === 'approver') return 'Corporate Approver';
    return 'Demo User';
  };

  const getUserInitials = () =>
    getNameInitials(userName, userEmail?.charAt(0).toUpperCase() || 'U');

  // Derive current page title
  const currentTitle = useMemo(() => {
    const segments = location.pathname.split('/').filter(Boolean);
    const lastSeg = segments[segments.length - 1];
    return PAGE_TITLES[lastSeg] || 'PulsePoint';
  }, [location.pathname]);

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 sm:gap-4 border-b border-slate-200 bg-white/95 px-4 sm:px-6 shadow-xs select-none backdrop-blur-md">
      {/* Left side: Hamburger Toggle & Page Title */}
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={handleSidebarClick}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
          aria-label="Toggle navigation menu"
          title="Toggle menu"
        >
          <PanelLeft className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <h1 className="truncate text-base sm:text-lg font-bold tracking-tight text-slate-900">
            {currentTitle}
          </h1>
          {/* <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/60">
            Enterprise v2.4
          </span> */}
        </div>
      </div>

      {/* Right side: Global Search, Notification Bell, Email Outbox, Profile & Exit */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {/* Quick Global Search */}
        {/* <form onSubmit={handleGlobalSearchSubmit} className="hidden md:flex items-center relative text-slate-400 focus-within:text-slate-600">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
          <input
            ref={searchInputRef}
            type="text"
            value={globalSearch}
            onChange={(e) => setGlobalSearch(e.target.value)}
            placeholder="Quick find (Press / to search)..."
            className="w-48 lg:w-64 pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition-all text-slate-800 placeholder:text-slate-400"
          />
        </form> */}

        {/* Notification Bell */}
        <button
          type="button"
          onClick={() => {
            setIsNotificationOpen(true);
            loadNotifications(true);
          }}
          className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
          aria-label="Notifications"
          title="Notifications"
        >
          <Bell className="h-4 w-4" />
          {unreadCount > 0 && (
            <span className="absolute top-1.5 right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white shadow-xs">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </button>

        {/* Email Preview */}
        <button
          type="button"
          onClick={() => {
            setSelectedEmailPreview(null);
            setIsEmailPreviewOpen(true);
          }}
          className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
          aria-label="Email Preview"
          title="Email Preview"
        >
          <Mail className="h-4 w-4" />
        </button>

        {/* Email Outbox & Notification Center */}
        {/* <button
          type="button"
          onClick={() => setIsOutboxOpen(true)}
          className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
          aria-label="Email Delivery Outbox"
          title="View Sent Emails & Action Links"
        >
          <Send className="h-4 w-4" />
          <span className="absolute top-1.5 right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-600 text-[10px] font-bold text-white shadow-xs">
            3
          </span>
        </button> */}

        {/* Separator */}
        <div className="h-5 w-px bg-slate-200 mx-1" />

        {/* Profile Dropdown */}
        <div className="relative" ref={profileRef}>
          <button
            type="button"
            onClick={() => setIsProfileOpen((prev) => !prev)}
            className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-slate-100 transition-colors cursor-pointer border border-transparent hover:border-slate-200"
            aria-expanded={isProfileOpen}
            aria-haspopup="true"
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-700 text-xs font-bold text-white shrink-0 shadow-xs">
              {getUserInitials()}
            </div>
            <div className="hidden sm:flex flex-col text-left">
              <span className="text-xs font-semibold text-slate-800 leading-tight">
                {getUserDisplayName()}
              </span>
              <span className="text-[10px] text-slate-500 leading-tight truncate max-w-[120px]">
                {userEmail}
              </span>
            </div>
            <ChevronDown className="h-3.5 w-3.5 text-slate-400 hidden sm:block" />
          </button>

          {isProfileOpen && (
            <div className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200 bg-white py-1.5 shadow-xl z-50 animate-in fade-in zoom-in-95 duration-100">
              <div className="px-3.5 py-2.5 border-b border-slate-100 sm:hidden">
                <p className="text-xs font-semibold text-slate-800">{getUserDisplayName()}</p>
                <p className="text-[11px] text-slate-500 truncate">{userEmail}</p>
              </div>

              {/* <div className="px-3 py-1.5 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                Account
              </div> */}

              {/* <button
                type="button"
                onClick={() => {
                  setIsProfileOpen(false);
                  navigate('/home');
                }}
                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer text-left"
              >
                <HomeIcon className="h-4 w-4 text-slate-500" />
                <span>Executive Dashboard</span>
              </button> */}

              {/* <button
                type="button"
                onClick={() => {
                  setIsProfileOpen(false);
                  navigate('/profile-card');
                }}
                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer text-left"
              >
                <UserIcon className="h-4 w-4 text-slate-500" />
                <span>My Profile Card</span>
              </button> */}

              {/* <div className="my-1 border-t border-slate-100" /> */}

              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer text-left"
              >
                <LogOut className="h-4 w-4" />
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </div>

        {/* Topbar Exit Button */}
        {/* <button
          type="button"
          onClick={handleLogout}
          className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
          title="Sign out"
        >
          <LogOut className="h-3.5 w-3.5 text-slate-500" />
          <span>Exit</span>
        </button> */}
      </div>

      {/* Existing CustomPanel for Notifications mounted in document.body to prevent containing block trap */}
      {typeof document !== 'undefined' &&
        createPortal(
          <CustomPanel
            isOpen={isNotificationOpen}
            title="Notifications"
            onClose={() => setIsNotificationOpen(false)}
            width="440px"
            showFooter={true}
            footer={
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => loadNotifications(true)}
                  className="text-xs text-emerald-600 hover:text-emerald-700 font-medium cursor-pointer"
                >
                  Refresh
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsNotificationOpen(false);
                    navigate('/inbox');
                  }}
                  className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                >
                  View all in Inbox &rarr;
                </button>
              </div>
            }
          >
            {isLoadingNotifications ? (
              <div className="flex flex-col items-center justify-center py-16 text-slate-500">
                <Loader2 className="h-6 w-6 animate-spin text-emerald-600 mb-2" />
                <span className="text-xs">Loading notifications...</span>
              </div>
            ) : notificationError ? (
              <div className="py-12 text-center">
                <p className="text-xs text-rose-600 mb-3">{notificationError}</p>
                <button
                  type="button"
                  onClick={() => loadNotifications(true)}
                  className="px-3 py-1.5 text-xs font-medium text-white bg-emerald-600 rounded-md hover:bg-emerald-700 transition"
                >
                  Retry
                </button>
              </div>
            ) : notifications.length === 0 ? (
              <div className="py-16 text-center text-slate-400">
                <Bell className="h-8 w-8 mx-auto mb-2 opacity-40 text-slate-400" />
                <p className="text-xs font-medium text-slate-500">No notifications available</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 -mx-6 -my-6">
                {notifications.map((item, idx) => {
                  const read = Boolean(item.IsRead);
                  const timeDisplay = item.NotificationAt ? String(item.NotificationAt).trim() : '';
                  const ticketId = Number(item.PatientTicketID ?? 0);
                  const hasValidTicketId = Number.isInteger(ticketId) && ticketId > 0;
                  const notificationId = Number(item.NotificationID ?? 0);

                  const handleNotificationClick = () => {
                    if (
                      !read &&
                      Number.isInteger(notificationId) &&
                      notificationId > 0 &&
                      userId &&
                      Number(userId) > 0
                    ) {
                      setNotifications((prev) =>
                        prev.map((n) =>
                          n.NotificationID === notificationId ? { ...n, IsRead: true } : n
                        )
                      );
                      setUnreadCount((prev) => Math.max(0, prev - 1));
                      void updatePulsePointNotificationRead({
                        channelId: 2,
                        referenceLogId: notificationId,
                        updatedBy: Number(userId),
                      }).catch(() => undefined);
                    }

                    setIsNotificationOpen(false);
                    navigate(hasValidTicketId ? '/ticket' : '/inbox');
                  };

                  return (
                    <div
                      key={item.NotificationID || idx}
                      role="button"
                      tabIndex={0}
                      onClick={handleNotificationClick}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleNotificationClick();
                        }
                      }}
                      className={`flex items-start gap-3 p-4 transition-colors cursor-pointer ${read ? 'bg-white hover:bg-slate-50' : 'bg-emerald-50/40 hover:bg-emerald-50/70'
                        }`}
                    >
                      {/* Status dot */}
                      <div className="mt-1 shrink-0">
                        {!read ? (
                          <span
                            className="block h-2.5 w-2.5 rounded-full bg-emerald-600 shadow-xs"
                            title="Unread"
                          />
                        ) : (
                          <span
                            className="block h-2.5 w-2.5 rounded-full bg-slate-300"
                            title="Read"
                          />
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <p
                            className={`text-xs truncate ${!read ? 'font-semibold text-slate-900' : 'font-medium text-slate-700'
                              }`}
                          >
                            {item.Title || 'Notification'}
                          </p>
                          {timeDisplay && (
                            <span className="text-[10px] text-slate-400 shrink-0">
                              {timeDisplay}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-600 line-clamp-3 mt-1 leading-relaxed">
                          {item.NotificationContent}
                        </p>
                        <div className="flex items-center gap-2 mt-2">
                          {hasValidTicketId && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                              Ticket #{ticketId}
                            </span>
                          )}
                          <span
                            className={`text-[10px] font-medium ${!read ? 'text-emerald-700' : 'text-slate-400'
                              }`}
                          >
                            {!read ? 'Unread' : 'Read'}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CustomPanel>,
          document.body
        )}

      {/* Email Preview CustomPanel */}
      {typeof document !== 'undefined' &&
        createPortal(
          <CustomPanel
            isOpen={isEmailPreviewOpen}
            title={selectedEmailPreview ? 'Email Content Preview' : 'Email Preview'}
            onClose={() => {
              setIsEmailPreviewOpen(false);
              setSelectedEmailPreview(null);
            }}
            width={selectedEmailPreview ? '640px' : '480px'}
            showFooter={true}
            footer={
              <div className="flex items-center justify-between">
                {selectedEmailPreview ? (
                  <button
                    type="button"
                    onClick={() => setSelectedEmailPreview(null)}
                    className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                  >
                    &larr; Back to Emails
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setEmailRefreshKey((k) => k + 1)}
                    className="text-xs text-emerald-600 hover:text-emerald-700 font-medium cursor-pointer"
                  >
                    Refresh
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setIsEmailPreviewOpen(false);
                    setSelectedEmailPreview(null);
                  }}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-100 transition cursor-pointer"
                >
                  Close
                </button>
              </div>
            }
          >
            <HeaderEmailPreview
              userId={userId}
              isOpen={isEmailPreviewOpen}
              selectedEmail={selectedEmailPreview}
              onSelectEmail={setSelectedEmailPreview}
              refreshKey={emailRefreshKey}
            />
          </CustomPanel>,
          document.body
        )}
    </header>
  );
};

export default Header;
