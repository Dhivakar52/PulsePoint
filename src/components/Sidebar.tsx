import React, { useState, useMemo, useEffect } from 'react';
import {
  LogOut,
  ChevronDown,
  X,
} from 'lucide-react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { getFilteredMenu, isMenuItemActive } from '../config/menu.config';
import {
  fetchUsers,
  parseApiResponse,
  type ApiUser,
} from '../services/servicesApi';
import { useAuthStore } from '../store/useAuthStore';
import layoutLogo from '../assets/images/layout_logo.png';
import treeLogo from '../assets/images/tree.png';

type NotificationApiRecord = Record<string, unknown>;

const getApiField = (record: NotificationApiRecord, field: string): unknown => {
  const entry = Object.entries(record).find(([key]) => key.toLowerCase() === field.toLowerCase());
  return entry?.[1];
};

export interface SidebarProps {
  isCollapsed: boolean;
  isMobileOpen: boolean;
  onToggle: () => void;
  onMobileClose: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  isCollapsed,
  isMobileOpen,
  onMobileClose,
}) => {
  const location = useLocation();
  const navigate = useNavigate();
  const userRole = useAuthStore((state) => state.userRole);
  const storeRoleName = useAuthStore((state) => state.roleName);
  const userEmail =
    useAuthStore((state) => state.userEmail) ||
    (userRole ? `${userRole}@srmtech.com` : 'user@srmtech.com');
  const userID = useAuthStore((state) => state.userId);
  const userName = useAuthStore((state) => state.userName);
  const logout = useAuthStore((state) => state.logout);

  const menuSections = useMemo(() => getFilteredMenu(userRole), [userRole]);

  const [fetchedRoleName, setFetchedRoleName] = useState('');
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    Survey: true,
    Settings: true,
  });

  // Ensure the section containing the active route stays expanded on refresh & back/forward navigation
  useEffect(() => {
    setOpenSections((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const section of menuSections) {
        const hasActiveChild = section.items.some((item) =>
          isMenuItemActive(location.pathname, item.url)
        );
        if (hasActiveChild && !next[section.title]) {
          next[section.title] = true;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [location.pathname, menuSections]);

  useEffect(() => {
    let cancelled = false;
    const currentUserID = Number(userID);
    if (storeRoleName || !Number.isInteger(currentUserID) || currentUserID <= 0) {
      setFetchedRoleName('');
      return;
    }

    const loadUserRoleName = async () => {
      try {
        const res = await fetchUsers({
          userID: currentUserID,
          userActive: true,
          pageNo: 1,
          recordCount: 100,
        });
        if (cancelled) return;
        const users = parseApiResponse<ApiUser>(res);
        const matched = users.find((u) => Number(u.UserID) === currentUserID) || users[0];
        const resolved = matched
          ? String(matched.RoleName ?? getApiField(matched as NotificationApiRecord, 'RoleName') ?? '').trim()
          : '';
        if (resolved) {
          setFetchedRoleName(resolved);
        }
      } catch (error) {
        console.error('Unable to fetch user role name:', error);
      }
    };

    void loadUserRoleName();
    return () => {
      cancelled = true;
    };
  }, [userID, storeRoleName]);

  const toggleSection = (sectionTitle: string) => {
    setOpenSections((prev) => ({
      ...prev,
      [sectionTitle]: !prev[sectionTitle],
    }));
  };

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  // Preserve established active-menu theme gradient
  const activeStyle: React.CSSProperties = {
    background: 'linear-gradient(90deg, rgb(8, 128, 94) 16%, rgb(24, 97, 174) 100%)',
    color: '#ffffff',
  };

  const showExpandedContent = !isCollapsed || isMobileOpen;

  const getUserDisplayName = () => {
    if (userName) return userName;
    if (userRole === 'admin') return 'System Administrator';
    if (userRole === 'approver') return 'Corporate Approver';
    return 'Demo User';
  };

  const getUserInitials = () => {
    if (userRole === 'admin') return 'DA';
    if (userRole === 'approver') return 'AP';
    return 'DU';
  };

  const getUserDisplayRoleName = () => {
    const dynamicRole = (storeRoleName || fetchedRoleName || '').trim();
    if (dynamicRole) return dynamicRole;
    if (userRole === 'admin') return 'Admin';
    if (userRole === 'approver') return 'Approver';
    return 'User';
  };

  return (
    <>
      {/* Mobile backdrop */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 bg-black/40 backdrop-blur-xs z-40 lg:hidden transition-opacity"
          onClick={onMobileClose}
        />
      )}

      {/* Main Sidebar - White Background & Clean Border */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-50 bg-white border-r border-slate-200 text-slate-800 transition-all duration-300 ease-in-out shadow-sm flex flex-col
          ${isCollapsed ? 'lg:w-[68px]' : 'lg:w-64'}
          ${isMobileOpen ? 'w-64 translate-x-0' : '-translate-x-full lg:translate-x-0'}
          overflow-hidden`}
        aria-label="Primary Navigation"
      >
        {/* Header with logo and mobile close */}
        <div
          className={`h-16 border-b border-slate-200 flex items-center shrink-0 bg-white ${
            showExpandedContent ? 'px-4 justify-between' : 'px-2 justify-center'
          }`}
        >
          <div
            className={`flex items-center overflow-hidden ${
              showExpandedContent ? 'gap-3' : 'justify-center w-full'
            }`}
          >
            {showExpandedContent ? (
              <img
                alt="logo"
                className="w-[106px] max-w-full h-[40px] object-contain"
                src={layoutLogo}
              />
            ) : (
              <img
                alt="logo"
                className="w-9 h-9 max-w-full max-h-10 object-contain"
                src={treeLogo}
              />
            )}
          </div>

          <button
            type="button"
            onClick={onMobileClose}
            className="lg:hidden p-1.5 rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
            aria-label="Close sidebar"
          >
            <X size={18} />
          </button>
        </div>

        {/* Navigation Sections: Survey & Settings */}
        <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-3" aria-label="Sidebar Sections">
          {menuSections.map((section, sectionIndex) => {
            const SectionIcon = section.icon;
            const isSectionOpen = openSections[section.title] ?? true;
            const hasActiveChild = section.items.some((item) =>
              isMenuItemActive(location.pathname, item.url)
            );

            if (!showExpandedContent) {
              return (
                <div
                  key={section.title}
                  className={sectionIndex > 0 ? 'border-t border-slate-100 pt-2 space-y-1' : 'space-y-1'}
                >
                  {section.items.map((item) => {
                    const ItemIcon = item.icon;
                    return (
                      <NavLink
                        key={item.url}
                        to={item.url}
                        onClick={onMobileClose}
                        title={item.title}
                        aria-label={item.title}
                        className={({ isActive }) =>
                          `group flex items-center justify-center w-full h-9 rounded-md transition-colors ${
                            isActive
                              ? 'shadow-xs text-white'
                              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                          }`
                        }
                        style={({ isActive }) => (isActive ? activeStyle : undefined)}
                      >
                        {({ isActive }) => (
                          <ItemIcon
                            className={`h-4 w-4 shrink-0 transition-colors ${
                              isActive ? 'text-white' : 'text-slate-500 group-hover:text-slate-900'
                            }`}
                          />
                        )}
                      </NavLink>
                    );
                  })}
                </div>
              );
            }

            return (
              <div
                key={section.title}
                className={sectionIndex > 0 ? 'border-t border-slate-100 pt-3 space-y-1' : 'space-y-1'}
              >
                <button
                  type="button"
                  onClick={() => toggleSection(section.title)}
                  aria-expanded={isSectionOpen}
                  className={`flex items-center gap-2.5 w-full h-9 px-3 rounded-md text-xs transition-colors cursor-pointer ${
                    hasActiveChild
                      ? 'font-semibold text-slate-900 bg-slate-100'
                      : 'font-semibold text-slate-700 hover:text-slate-900 hover:bg-slate-100/70'
                  }`}
                >
                  <SectionIcon
                    className={`h-4 w-4 shrink-0 ${
                      hasActiveChild ? 'text-[#08805e]' : 'text-slate-500'
                    }`}
                  />
                  <span className="truncate flex-1 text-left">{section.title}</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-slate-500 transition-transform duration-200 ${
                      isSectionOpen ? 'rotate-0' : '-rotate-90'
                    }`}
                  />
                </button>

                {isSectionOpen && (
                  <div className="space-y-0.5 py-0.5">
                    {section.items.map((item) => {
                      const ItemIcon = item.icon;
                      return (
                        <NavLink
                          key={item.url}
                          to={item.url}
                          onClick={onMobileClose}
                          className={({ isActive }) =>
                            `group flex items-center gap-2.5 w-full h-9 pl-7 pr-3 rounded-md text-xs transition-colors ${
                              isActive
                                ? 'font-semibold text-white shadow-xs'
                                : 'font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                            }`
                          }
                          style={({ isActive }) => (isActive ? activeStyle : undefined)}
                        >
                          {({ isActive }) => (
                            <>
                              <ItemIcon
                                className={`h-4 w-4 shrink-0 transition-colors ${
                                  isActive ? 'text-white' : 'text-slate-500 group-hover:text-slate-900'
                                }`}
                              />
                              <span className="truncate">{item.title}</span>
                            </>
                          )}
                        </NavLink>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* User Footer */}
        <div className="border-t border-slate-200 p-3 shrink-0 bg-slate-50/70">
          <div className="flex items-center gap-2.5 mb-2.5">
            <div className="w-8 h-8 rounded-full bg-emerald-700 text-white text-xs font-bold flex items-center justify-center shrink-0 shadow-xs">
              {getUserInitials()}
            </div>
            {showExpandedContent && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-slate-800">
                  {getUserDisplayName()}
                </p>
                <p className="truncate text-[10px] text-slate-500 font-mono">
                  {userEmail}
                </p>
                <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded text-[9px] font-semibold bg-emerald-100 text-emerald-800">
                  {getUserDisplayRoleName()}
                </span>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleLogout}
            title={isCollapsed && !isMobileOpen ? 'Log out' : undefined}
            className={`flex items-center gap-2 w-full h-8 rounded-md text-xs font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer border border-slate-200/60 bg-white ${
              isCollapsed && !isMobileOpen ? 'justify-center px-0' : 'px-2.5'
            }`}
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" />
            {showExpandedContent && <span>Log out</span>}
          </button>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
