import React, { useState, useRef, useEffect } from "react";
import type { ColumnDef, VisibilityState } from "@tanstack/react-table";
import {
  SlidersHorizontal,
  Filter,
  FileSpreadsheet,
  Printer,
  Plus,
} from "lucide-react";
import { CustomPanel } from "@/common/CustomPanel";
import { ShowHideColumns, type ColumnVisibilityItem } from "@/common/Column";
import { TableSearch } from "@/common/TableSearch";
import { cn } from "@/lib/utils";

export interface ExtraAddButton {
  onClick: () => void;
  title: string;
  icon?: React.ReactNode;
  className?: string;
}

export interface TableToolbarActionsProps<TData = unknown, TValue = unknown> {
  // 1. Show/Hide Columns action
  beforeColumnVisibilityActions?: React.ReactNode;
  columns?: ColumnDef<TData, TValue>[];
  columnOptions?: ColumnVisibilityItem[];
  columnVisibility?: VisibilityState;
  onColumnVisibilityChange?: (
    updater: VisibilityState | ((prev: VisibilityState) => VisibilityState)
  ) => void;
  defaultColumnVisibility?: VisibilityState;
  mandatoryColumns?: string[];
  showColumnVisibilityAction?: boolean;

  // 2. Search action
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  searchDelay?: number;
  searchAllowClear?: boolean;
  searchClassName?: string;
  showSearchAction?: boolean;

  // 3. Filter action
  onOpenFilter?: () => void;
  onCloseFilter?: () => void;
  isFilterOpen?: boolean;
  hasActiveFilters?: boolean;
  onClearFilters?: () => void;
  onApplyFilters?: () => void;
  activeFilterCount?: number;

  // Built-in Custom Filter Panel
  filterPanelContent?: React.ReactNode;
  filterPanelTitle?: string;
  filterPanelWidth?: string;

  // 4. Other actions (Export, Print, Add, Custom)
  onExport?: () => void;
  exportTitle?: string;
  onPrint?: () => void;
  onAdd?: () => void;
  addTitle?: string;
  extraAddButtons?: ExtraAddButton[];
  extraActions?: React.ReactNode;

  // Visibility flags
  showFilterAction?: boolean;
  showExportAction?: boolean;
  showPrintAction?: boolean;
  className?: string;
}

export function TableToolbarActions<TData = unknown, TValue = unknown>({
  beforeColumnVisibilityActions,
  columns,
  columnOptions,
  columnVisibility,
  onColumnVisibilityChange,
  defaultColumnVisibility,
  mandatoryColumns,
  showColumnVisibilityAction = true,
  searchValue,
  onSearchChange,
  searchPlaceholder = "Search...",
  searchDelay = 300,
  searchAllowClear = false,
  searchClassName,
  showSearchAction = true,
  onOpenFilter,
  onCloseFilter,
  isFilterOpen: controlledIsFilterOpen,
  hasActiveFilters = false,
  onClearFilters,
  onApplyFilters,
  activeFilterCount,
  filterPanelContent,
  filterPanelTitle = "Filter Records",
  filterPanelWidth = "680px",
  onExport,
  exportTitle = "Export to CSV",
  onPrint,
  onAdd,
  addTitle = "Add New",
  extraAddButtons,
  extraActions,
  showExportAction = true,
  showPrintAction = true,
  className = "",
}: TableToolbarActionsProps<TData, TValue>) {
  const [internalFilterOpen, setInternalFilterOpen] = useState(false);
  const [showActions, setShowActions] = useState(false);
  const actionRef = useRef<HTMLDivElement>(null);

  const isFilterOpen =
    controlledIsFilterOpen !== undefined
      ? controlledIsFilterOpen
      : internalFilterOpen;

  const handleOpenFilter = () => {
    if (controlledIsFilterOpen === undefined) {
      setInternalFilterOpen(true);
    }
    onOpenFilter?.();
  };

  const handleCloseFilter = () => {
    if (controlledIsFilterOpen === undefined) {
      setInternalFilterOpen(false);
    }
    onCloseFilter?.();
  };

  // Close popup menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (actionRef.current && !actionRef.current.contains(e.target as Node)) {
        setShowActions(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleDefaultPrint = () => {
    window.print();
  };

  const hasColumnConfig =
    showColumnVisibilityAction &&
    Boolean(columnVisibility && onColumnVisibilityChange) &&
    Boolean((columns && columns.length > 0) || (columnOptions && columnOptions.length > 0));

  const hasSearch = showSearchAction && Boolean(onSearchChange);

  return (
    <>
      <div
        className={cn(
          "flex flex-wrap items-center gap-2.5 w-full min-w-0 xl:w-auto xl:justify-end",
          className
        )}
      >
        {beforeColumnVisibilityActions}

        {/* 1. Show/Hide Columns (immediately before Search) */}
        {hasColumnConfig && columnVisibility && onColumnVisibilityChange && (
          <ShowHideColumns
            columns={columns}
            columnOptions={columnOptions}
            columnVisibility={columnVisibility}
            onColumnVisibilityChange={onColumnVisibilityChange}
            defaultColumnVisibility={defaultColumnVisibility}
            mandatoryColumns={mandatoryColumns}
          />
        )}

        {/* 2. Search */}
        {hasSearch && onSearchChange && (
          <div
            className={cn(
              "w-full sm:w-60 md:w-64 min-w-0 flex-1 sm:flex-initial",
              searchClassName
            )}
          >
            <TableSearch
              value={searchValue ?? ""}
              onChange={onSearchChange}
              placeholder={searchPlaceholder}
              delay={searchDelay}
              allowClear={searchAllowClear}
            />
          </div>
        )}

        {/* 3. Other Actions (Filter inside actions menu, Export, Print, Add, Custom) */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Table Actions (Filter, Export, Print) Trigger Button */}
          {(showExportAction || showPrintAction || onOpenFilter) && (
            <div className="relative shrink-0" ref={actionRef}>
              <button
                type="button"
                onClick={() => setShowActions((prev) => !prev)}
                className={`h-9 px-2.5 flex items-center gap-1.5 border rounded-lg transition-all cursor-pointer shadow-xs text-xs font-medium ${hasActiveFilters
                  ? "border-blue-500 bg-blue-50/80 text-blue-700 font-semibold"
                  : "border-slate-200 bg-white hover:bg-slate-50 text-slate-600"
                  }`}
                title="Table Actions & Filters"
                aria-label="Table Actions"
                aria-expanded={showActions}
              >
                <SlidersHorizontal className="h-4 w-4" />
                {activeFilterCount && activeFilterCount > 0 ? (
                  <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-emerald-600 text-white text-[10px] font-bold">
                    {activeFilterCount}
                  </span>
                ) : hasActiveFilters ? (
                  <span className="w-2 h-2 rounded-full bg-emerald-600"></span>
                ) : null}
              </button>

              {/* Actions Floating Popup Menu */}
              {showActions && (
                <div
                  className="absolute right-0 mt-2 bg-white border border-slate-200/90 rounded-2xl shadow-xl p-2 flex items-center gap-2 z-50 whitespace-nowrap animate-in fade-in zoom-in-95 duration-100"
                  role="menu"
                >
                  {onOpenFilter && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowActions(false);
                        handleOpenFilter();
                      }}
                      className={`p-2 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-medium ${hasActiveFilters ? "text-blue-600 bg-blue-50 font-semibold" : "text-slate-600 hover:text-slate-900"
                        }`}
                      title="Filter Records"
                      aria-label="Filter Records"
                    >
                      <Filter className="w-4 h-4 text-slate-500" />
                      {activeFilterCount && activeFilterCount > 0 ? (
                        <span className="px-1.5 py-0.2 rounded-full bg-emerald-600 text-white text-[10px] font-bold">
                          {activeFilterCount}
                        </span>
                      ) : hasActiveFilters ? (
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
                      ) : null}
                    </button>
                  )}

                  {showExportAction && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowActions(false);
                        if (onExport) {
                          onExport();
                        }
                      }}
                      className="p-2 rounded-xl hover:bg-slate-100 text-slate-600 hover:text-slate-900 transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-medium"
                      title={exportTitle}
                      aria-label={exportTitle}
                    >
                      <FileSpreadsheet className="w-4 h-4 text-slate-500" />
                    </button>
                  )}

                  {showPrintAction && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowActions(false);
                        if (onPrint) {
                          onPrint();
                        } else {
                          handleDefaultPrint();
                        }
                      }}
                      className="p-2 rounded-xl hover:bg-slate-100 text-slate-600 hover:text-slate-900 transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-medium"
                      title="Print"
                      aria-label="Print"
                    >
                      <Printer className="w-4 h-4 text-slate-500" />
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Primary Add Button */}
          {onAdd && (
            <button
              type="button"
              onClick={onAdd}
              className="h-9 w-9 p-0 shrink-0 text-white cursor-pointer bg-emerald-600 hover:bg-emerald-700 rounded-lg flex items-center justify-center shadow-xs transition-colors"
              title={addTitle}
              aria-label={addTitle}
            >
              <Plus className="h-4 w-4" strokeWidth={2.2} />
            </button>
          )}

          {/* Additional Add Buttons (if any) */}
          {extraAddButtons?.map((btn, idx) => (
            <button
              key={idx}
              type="button"
              onClick={btn.onClick}
              className={
                btn.className ||
                "h-9 w-9 p-0 shrink-0 text-white cursor-pointer bg-emerald-600 hover:bg-blue-700 rounded-md flex items-center justify-center shadow-xs transition-colors"
              }
              title={btn.title}
              aria-label={btn.title}
            >
              {btn.icon || <Plus className="h-4 w-4" />}
            </button>
          ))}

          {/* Custom Other Actions */}
          {extraActions}
        </div>
      </div>

      {/* Built-in Custom Filter Panel */}
      {filterPanelContent && (
        <CustomPanel
          isOpen={isFilterOpen}
          title={filterPanelTitle}
          width={filterPanelWidth}
          onClose={handleCloseFilter}
          onCancel={onClearFilters ?? handleCloseFilter}
          onSave={onApplyFilters}
          saveLabel="Apply Filters"
          cancelLabel="Reset Filters"
          footerExtra={
            onClearFilters && hasActiveFilters ? (
              <button
                type="button"
                onClick={onClearFilters}
                className="text-xs text-slate-500 hover:text-rose-600 font-medium transition cursor-pointer"
              >
                Clear all
              </button>
            ) : undefined
          }
        >
          {filterPanelContent}
        </CustomPanel>
      )}
    </>
  );
}

export default TableToolbarActions;
