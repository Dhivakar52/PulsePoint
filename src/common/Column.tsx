import { useMemo, useState } from "react";
import type { ColumnDef, VisibilityState } from "@tanstack/react-table";
import { Columns3, Lock, RotateCcw, Search, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export interface ColumnVisibilityItem {
  id: string;
  label: string;
  mandatory?: boolean;
}

export interface ShowHideColumnsProps<TData = unknown, TValue = unknown> {
  /** TanStack Table column definitions used by the current screen */
  columns?: ColumnDef<TData, TValue>[];
  /** Optional explicit column configuration items (alternative to `columns`) */
  columnOptions?: ColumnVisibilityItem[];
  /** Controlled visibility map (`{ [columnId]: boolean }`, missing/true = visible, false = hidden) */
  columnVisibility: VisibilityState;
  /** Callback invoked when column visibility changes */
  onColumnVisibilityChange: (
    updater: VisibilityState | ((prev: VisibilityState) => VisibilityState)
  ) => void;
  /** Default visibility map restored on Reset to Default */
  defaultColumnVisibility?: VisibilityState;
  /** Column IDs that must never be hidden */
  mandatoryColumns?: string[];
  /** Optional button label */
  label?: string;
  /** Optional extra className for the trigger button */
  className?: string;
}

const formatFallbackLabel = (id: string): string => {
  return id
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
};

/**
 * Extracts normalized column metadata (id, label, mandatory) from TanStack ColumnDef[]
 * while preserving the exact original column order.
 */
function extractColumnVisibilityItems<TData, TValue>(
  columns: ColumnDef<TData, TValue>[],
  mandatoryColumns: string[] = []
): ColumnVisibilityItem[] {
  const mandatorySet = new Set(mandatoryColumns);

  return columns
    .map((col, index): ColumnVisibilityItem | null => {
      const colWithAccessors = col as {
        id?: string;
        accessorKey?: string;
        header?: unknown;
        enableHiding?: boolean;
        meta?: { label?: string; mandatory?: boolean; required?: boolean };
      };

      const rawId =
        colWithAccessors.id ??
        (typeof colWithAccessors.accessorKey === "string"
          ? colWithAccessors.accessorKey.replace(/\./g, "_")
          : undefined);

      const id = rawId || `column_${index}`;
      const headerLabel =
        colWithAccessors.meta?.label ||
        (typeof colWithAccessors.header === "string" && colWithAccessors.header.trim()
          ? colWithAccessors.header.trim()
          : formatFallbackLabel(id));

      const isMandatory =
        colWithAccessors.enableHiding === false ||
        colWithAccessors.meta?.mandatory === true ||
        colWithAccessors.meta?.required === true ||
        mandatorySet.has(id);

      return {
        id,
        label: headerLabel,
        mandatory: isMandatory,
      };
    })
    .filter((item): item is ColumnVisibilityItem => item !== null);
}

const isVisibilityEqual = (a: VisibilityState, b: VisibilityState, items: ColumnVisibilityItem[]) => {
  return items.every((item) => {
    const aVisible = a[item.id] !== false;
    const bVisible = b[item.id] !== false;
    return aVisible === bVisible;
  });
};

export function ShowHideColumns<TData = unknown, TValue = unknown>({
  columns,
  columnOptions,
  columnVisibility,
  onColumnVisibilityChange,
  defaultColumnVisibility = {},
  mandatoryColumns = [],
  label = "Show/Hide Columns",
  className,
}: ShowHideColumnsProps<TData, TValue>) {
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const allColumns = useMemo<ColumnVisibilityItem[]>(() => {
    if (columnOptions && columnOptions.length > 0) {
      const mandatorySet = new Set(mandatoryColumns);
      return columnOptions.map((item) => ({
        ...item,
        mandatory: Boolean(item.mandatory || mandatorySet.has(item.id)),
      }));
    }
    if (columns && columns.length > 0) {
      return extractColumnVisibilityItems(columns, mandatoryColumns);
    }
    return [];
  }, [columnOptions, columns, mandatoryColumns]);

  const filteredColumns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allColumns;
    return allColumns.filter(
      (col) =>
        col.label.toLowerCase().includes(q) || col.id.toLowerCase().includes(q)
    );
  }, [allColumns, searchQuery]);

  const visibleCount = useMemo(
    () => allColumns.filter((col) => columnVisibility[col.id] !== false).length,
    [allColumns, columnVisibility]
  );
  const totalCount = allColumns.length;
  const hiddenCount = totalCount - visibleCount;

  const isDefaultState = useMemo(
    () => isVisibilityEqual(columnVisibility, defaultColumnVisibility, allColumns),
    [columnVisibility, defaultColumnVisibility, allColumns]
  );

  const handleToggleColumn = (col: ColumnVisibilityItem) => {
    const currentlyVisible = columnVisibility[col.id] !== false;
    if (currentlyVisible && col.mandatory) {
      return;
    }
    if (currentlyVisible && visibleCount <= 1) {
      return;
    }

    onColumnVisibilityChange((prev) => ({
      ...prev,
      [col.id]: !currentlyVisible,
    }));
  };

  const handleResetToDefault = () => {
    onColumnVisibilityChange({ ...defaultColumnVisibility });
  };

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setSearchQuery("");
    }
  };

  if (totalCount === 0) return null;

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "h-9 px-3 flex items-center gap-1.5 border rounded-lg transition-all cursor-pointer shadow-xs text-xs font-medium shrink-0 whitespace-nowrap",
            hiddenCount > 0
              ? "border-blue-500 bg-blue-50/80 text-blue-700 font-semibold"
              : "border-slate-200 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900",
            className
          )}
          title={label}
          aria-label={label}
          aria-expanded={open}
        >
          <Columns3
            className={cn(
              "h-3.5 w-3.5 shrink-0",
              hiddenCount > 0 ? "text-blue-600" : "text-slate-500"
            )}
          />
          <span>{label}</span>
          <span
            className={cn(
              "ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-semibold leading-none",
              hiddenCount > 0
                ? "bg-emerald-600 text-white font-bold"
                : "bg-slate-100 text-slate-600"
            )}
          >
            {visibleCount}/{totalCount}
          </span>
        </button>
      </PopoverTrigger>

      <PopoverContent
        align="start"
        sideOffset={6}
        collisionPadding={12}
        className="w-72 max-w-[calc(100vw-1.5rem)] p-0 rounded-xl border border-slate-200/90 bg-white shadow-xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-slate-100 bg-slate-50/70">
          <div>
            <h3 className="text-xs font-semibold text-slate-900">
              Show / Hide Columns
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {visibleCount} of {totalCount} columns visible
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleOpenChange(false)}
            className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer"
            aria-label="Close columns panel"
            title="Close"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Column Search (shown when screen has many columns) */}
        {totalCount > 6 && (
          <div className="px-3 pt-2.5 pb-1.5 border-b border-slate-100">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search columns..."
                aria-label="Search columns"
                className="w-full pl-8 pr-7 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  aria-label="Clear column search"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Column Checklist */}
        <div
          className="max-h-64 overflow-y-auto p-1.5 space-y-0.5"
          role="group"
          aria-label="Toggle table columns"
        >
          {filteredColumns.length === 0 ? (
            <div className="py-5 text-center text-xs text-slate-400">
              No matching columns
            </div>
          ) : (
            filteredColumns.map((col) => {
              const isVisible = columnVisibility[col.id] !== false;
              const isLastVisible = isVisible && visibleCount <= 1;
              const isDisabled = Boolean(col.mandatory || isLastVisible);

              return (
                <label
                  key={col.id}
                  title={
                    col.mandatory
                      ? "Required column cannot be hidden"
                      : isLastVisible
                        ? "At least one column must remain visible"
                        : undefined
                  }
                  className={cn(
                    "flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs transition-colors select-none",
                    isDisabled
                      ? "opacity-75 cursor-not-allowed bg-slate-50/50"
                      : "cursor-pointer hover:bg-slate-100/80"
                  )}
                >
                  <input
                    type="checkbox"
                    checked={isVisible}
                    disabled={isDisabled}
                    onChange={() => handleToggleColumn(col)}
                    className="h-3.5 w-3.5 rounded border-slate-300 accent-[#08805e] text-[#08805e] focus:ring-[#08805e]/30 cursor-pointer disabled:cursor-not-allowed shrink-0"
                  />
                  <span
                    className={cn(
                      "flex-1 truncate",
                      isVisible ? "font-medium text-slate-800" : "text-slate-400"
                    )}
                  >
                    {col.label}
                  </span>
                  {col.mandatory ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-400 shrink-0">
                      <Lock className="h-2.5 w-2.5" />
                      Required
                    </span>
                  ) : !isVisible ? (
                    <span className="text-[10px] font-medium text-slate-400 shrink-0">
                      Hidden
                    </span>
                  ) : null}
                </label>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 px-3 py-2 border-t border-slate-100 bg-slate-50/70">
          <button
            type="button"
            onClick={handleResetToDefault}
            disabled={isDefaultState}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:bg-transparent"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset to Default</span>
          </button>

          <button
            type="button"
            onClick={() => handleOpenChange(false)}
            className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export default ShowHideColumns;
