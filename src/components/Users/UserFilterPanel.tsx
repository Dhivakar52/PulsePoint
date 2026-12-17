import React, { useEffect } from "react";
import { ChevronDown, X } from "lucide-react";
import { FilterGrid } from "@/common/FilterGrid";
import { EMPTY_USER_FILTERS, type UserFilterValues } from "@/mocks/users.mock";
import "./UserFilterPanel.css";

export interface UserFilterRoleOption {
  id: string;
  name: string;
}

export interface UserFilterPanelProps {
  isOpen: boolean;
  filters: UserFilterValues;
  roleOptions: UserFilterRoleOption[];
  onFiltersChange: (next: UserFilterValues) => void;
  onSearch: () => void;
  onClose: () => void;
}

export const UserFilterPanel: React.FC<UserFilterPanelProps> = ({
  isOpen,
  filters,
  roleOptions,
  onFiltersChange,
  onSearch,
  onClose,
}) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else if (document.querySelectorAll('[role="dialog"]').length === 0) {
      document.body.style.overflow = "";
    }
    return () => {
      if (document.querySelectorAll('[role="dialog"]').length <= 1) {
        document.body.style.overflow = "";
      }
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleClear = () => {
    onFiltersChange({ ...EMPTY_USER_FILTERS });
  };

  const handleFormSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    onSearch();
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end overflow-hidden">
      {/* Dark transparent overlay with blur */}
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Right-side Slide-over Panel */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="user-filter-panel-title"
        onClick={(e) => e.stopPropagation()}
        className="user-filter-panel-enter relative z-10 flex flex-col w-full sm:w-[640px] md:w-[680px] max-w-full h-full bg-white shadow-2xl border-l border-slate-200 overflow-x-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-white border-b border-[#7c3aed] shrink-0">
          <h3
            id="user-filter-panel-title"
            className="text-base sm:text-lg font-semibold text-slate-900"
          >
            Filter
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label="Close filter panel"
            title="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Filter Content + Fixed Footer */}
        <form
          onSubmit={handleFormSubmit}
          className="flex-1 flex flex-col min-h-0"
        >
          <div className="flex-1 overflow-y-auto overflow-x-hidden p-6">
            <FilterGrid>
              {/* Row 1: First Name & Last Name */}
              <div>
                <label
                  htmlFor="users-filter-first-name"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  First Name
                </label>
                <input
                  id="users-filter-first-name"
                  type="text"
                  value={filters.firstName}
                  onChange={(e) =>
                    onFiltersChange({ ...filters, firstName: e.target.value })
                  }
                  placeholder="Enter first name"
                  className="w-full h-9 px-3 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-600/20 focus:border-[#7c3aed] transition-all"
                />
              </div>

              <div>
                <label
                  htmlFor="users-filter-last-name"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Last Name
                </label>
                <input
                  id="users-filter-last-name"
                  type="text"
                  value={filters.lastName}
                  onChange={(e) =>
                    onFiltersChange({ ...filters, lastName: e.target.value })
                  }
                  placeholder="Enter last name"
                  className="w-full h-9 px-3 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-600/20 focus:border-[#7c3aed] transition-all"
                />
              </div>

              {/* Row 2: Email & Role Name */}
              <div>
                <label
                  htmlFor="users-filter-email"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Email
                </label>
                <input
                  id="users-filter-email"
                  type="text"
                  value={filters.email}
                  onChange={(e) =>
                    onFiltersChange({ ...filters, email: e.target.value })
                  }
                  placeholder="Enter email"
                  className="w-full h-9 px-3 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-600/20 focus:border-[#7c3aed] transition-all"
                />
              </div>

              <div>
                <label
                  htmlFor="users-filter-role"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Role Name
                </label>
                <div className="relative">
                  <select
                    id="users-filter-role"
                    value={filters.role}
                    onChange={(e) =>
                      onFiltersChange({ ...filters, role: e.target.value })
                    }
                    className="w-full h-9 pl-3 pr-8 text-xs sm:text-sm text-slate-800 bg-white border border-slate-300 rounded-lg appearance-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-purple-600/20 focus:border-[#7c3aed] transition-all"
                  >
                    <option value="">Select Role</option>
                    {roleOptions.map((role) => (
                      <option key={role.id} value={role.id}>
                        {role.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                </div>
              </div>
            </FilterGrid>

            {/* Clear Button below filter fields, aligned right */}
            <div className="flex justify-end mt-5">
              <button
                type="button"
                onClick={handleClear}
                className="h-9 px-5 rounded-lg border border-[#047457] bg-[#047457] hover:bg-[#036048] text-white text-xs sm:text-sm font-medium inline-flex items-center justify-center shadow-xs transition-colors cursor-pointer"
              >
                Clear
              </button>
            </div>
          </div>

          {/* Fixed Footer */}
          <div className="shrink-0 px-6 py-3.5 bg-white border-t border-slate-200 shadow-[0_-4px_12px_-4px_rgba(15,23,42,0.08)] flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="btn btn-outline !min-h-0 h-9 px-5 rounded-lg text-xs sm:text-sm font-medium cursor-pointer"
            >
              Close
            </button>
            <button
              type="submit"
              className="h-9 px-5 rounded-lg border border-[#047457] bg-[#047457] hover:bg-[#036048] text-white text-xs sm:text-sm font-medium inline-flex items-center justify-center shadow-xs transition-colors cursor-pointer"
            >
              Search
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default UserFilterPanel;
