import React from "react";
import { cn } from "@/lib/utils";

export interface SkeletonColumnDef {
  id?: string;
  accessorKey?: string;
  header?: React.ReactNode;
  width?: number | string;
  minWidth?: number | string;
  maxWidth?: number | string;
  align?: "left" | "center" | "right";
  type?: "id" | "title" | "status" | "actions" | "date" | "text";
  sticky?: "left" | "right";
  className?: string;
}

export interface DataTableSkeletonProps {
  /**
   * Number of columns to render, or explicit column definitions
   */
  columns?: number | SkeletonColumnDef[];
  columnCount?: number;

  /**
   * Number of rows to render (default: 5, recommended 5-10 based on table page size)
   */
  rows?: number;
  rowCount?: number;

  /**
   * Whether to display the table header (default: true)
   */
  showHeader?: boolean;
  headerClassName?: string;
  headCellClassName?: string;

  /**
   * Custom styling classes
   */
  containerClassName?: string;
  tableClassName?: string;
  rowClassName?: string;
  cellClassName?: string;
}

// Shimmer gradient style with subtle emerald brand tint (#08805e)
const skeletonShimmerStyle: React.CSSProperties = {
  background:
    "linear-gradient(90deg, #f1f5f9 0%, #e2e8f0 25%, rgba(8, 128, 94, 0.08) 50%, #e2e8f0 75%, #f1f5f9 100%)",
  backgroundSize: "250% 100%",
  animation: "dtSkeletonShimmer 1.8s ease-in-out infinite",
};

// Shimmer keyframe injector (singleton)
if (typeof document !== "undefined" && !document.getElementById("dt-skeleton-shimmer-style")) {
  const styleEl = document.createElement("style");
  styleEl.id = "dt-skeleton-shimmer-style";
  styleEl.innerHTML = `
    @keyframes dtSkeletonShimmer {
      0% { background-position: 200% 0; }
      100% { background-position: -200% 0; }
    }
  `;
  document.head.appendChild(styleEl);
}

/**
 * Helper to determine the cell skeleton shape based on column metadata or index
 */
function getSkeletonCellContent(colDef: SkeletonColumnDef, colIndex: number, rowIndex: number) {
  const idStr = String(colDef.id || colDef.accessorKey || "").toLowerCase();
  const headerStr = typeof colDef.header === "string" ? colDef.header.toLowerCase() : "";

  const isActions =
    colDef.type === "actions" ||
    idStr.includes("action") ||
    headerStr.includes("action");

  const isId =
    colDef.type === "id" ||
    idStr === "id" ||
    idStr === "number" ||
    idStr.includes("id") ||
    idStr.includes("code") ||
    headerStr.includes("id");

  const isStatus =
    colDef.type === "status" ||
    idStr.includes("status") ||
    headerStr.includes("status");

  const isDate =
    colDef.type === "date" ||
    idStr.includes("date") ||
    idStr.includes("time") ||
    headerStr.includes("date") ||
    headerStr.includes("deadline");

  if (isActions) {
    return (
      <div className="flex items-center justify-center gap-1.5">
        <div
          className="h-7 w-7 rounded-md"
          style={skeletonShimmerStyle}
        />
        <div
          className="h-7 w-7 rounded-md hidden sm:block"
          style={skeletonShimmerStyle}
        />
      </div>
    );
  }

  if (isId) {
    return (
      <div
        className="h-4 w-16 sm:w-20 rounded"
        style={skeletonShimmerStyle}
      />
    );
  }

  if (isStatus) {
    return (
      <div
        className="h-6 w-20 sm:w-24 rounded-full"
        style={skeletonShimmerStyle}
      />
    );
  }

  if (isDate) {
    return (
      <div
        className="h-4 w-24 rounded"
        style={skeletonShimmerStyle}
      />
    );
  }

  // Realistic varying widths for body text based on row and column index
  const widths = ["w-3/4", "w-5/6", "w-2/3", "w-4/5", "w-1/2"];
  const widthClass = widths[(colIndex + rowIndex) % widths.length];

  return (
    <div
      className={cn("h-4 rounded", widthClass)}
      style={skeletonShimmerStyle}
    />
  );
}

export interface SkeletonStickyColInfo {
  isSticky?: boolean;
  position?: "left" | "right";
  offset?: number;
  width?: number;
  isLastLeftSticky?: boolean;
  isFirstRightSticky?: boolean;
}

/**
 * DataTableSkeletonRows
 * Reusable skeleton rows component that can be placed directly inside any table's <tbody>.
 */
export interface DataTableSkeletonRowsProps {
  columns: number | SkeletonColumnDef[];
  rowCount?: number;
  stickyMap?: Map<string, SkeletonStickyColInfo>;
  rowClassName?: string;
  cellClassName?: string;
}

export const DataTableSkeletonRows: React.FC<DataTableSkeletonRowsProps> = ({
  columns,
  rowCount = 5,
  stickyMap,
  rowClassName,
  cellClassName,
}) => {
  const colList: SkeletonColumnDef[] = Array.isArray(columns)
    ? columns
    : Array.from({ length: typeof columns === "number" ? columns : 5 }).map((_, i) => ({
        id: `col-${i}`,
      }));

  return (
    <>
      {Array.from({ length: rowCount }).map((_, rowIndex) => (
        <tr
          key={`dt-skeleton-row-${rowIndex}`}
          className={cn("bg-white border-b border-slate-100", rowClassName)}
        >
          {colList.map((col, colIndex) => {
            const colId = col.id || col.accessorKey || `col-${colIndex}`;
            const stickyInfo = stickyMap?.get(colId);
            const isSticky = Boolean(stickyInfo?.isSticky);

            const stickyStyle: React.CSSProperties = isSticky
              ? {
                  position: "sticky",
                  zIndex: 10,
                  ...(stickyInfo?.position === "left" ? { left: stickyInfo.offset } : {}),
                  ...(stickyInfo?.position === "right" ? { right: stickyInfo.offset } : {}),
                  ...(stickyInfo?.width
                    ? {
                        width: stickyInfo.width,
                        minWidth: stickyInfo.width,
                        maxWidth: stickyInfo.width,
                      }
                    : {}),
                }
              : {};

            const isActionsCol =
              colId.toLowerCase().includes("action") ||
              String(col.header || "").toLowerCase().includes("action");

            return (
              <td
                key={`dt-skeleton-cell-${rowIndex}-${colIndex}`}
                style={stickyStyle}
                className={cn(
                  "px-4 py-3.5 text-xs border-b border-slate-100 align-middle",
                  isActionsCol && "text-center !w-24 !min-w-[96px] !max-w-[96px] actions-col",
                  isSticky && "bg-white",
                  stickyInfo?.isLastLeftSticky &&
                    "border-r border-slate-200/90 shadow-[4px_0_8px_-2px_rgba(0,0,0,0.08)]",
                  stickyInfo?.isFirstRightSticky &&
                    "border-l border-slate-200/90 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.08)]",
                  isSticky &&
                    stickyInfo?.position === "left" &&
                    !stickyInfo.isLastLeftSticky &&
                    "border-r border-slate-100",
                  cellClassName
                )}
              >
                {getSkeletonCellContent(col, colIndex, rowIndex)}
              </td>
            );
          })}
        </tr>
      ))}
    </>
  );
};

/**
 * DataTableSkeleton
 * Standalone, fully styled data table skeleton matching the application theme.
 */
export const DataTableSkeleton: React.FC<DataTableSkeletonProps> = ({
  columns = 6,
  columnCount,
  rows = 5,
  rowCount,
  showHeader = true,
  headerClassName = "bg-[#0B132B]",
  headCellClassName,
  containerClassName,
  tableClassName,
  rowClassName,
  cellClassName,
}) => {
  const effectiveRowCount = rowCount ?? rows ?? 5;
  const numColumns = columnCount ?? (typeof columns === "number" ? columns : columns.length);
  const colDefs: SkeletonColumnDef[] = Array.isArray(columns)
    ? columns
    : Array.from({ length: numColumns }).map((_, idx) => ({ id: `col-${idx}` }));

  return (
    <div
      className={cn(
        "w-full overflow-x-auto rounded-lg border border-slate-200/90 shadow-xs bg-white",
        containerClassName
      )}
      role="status"
      aria-label="Loading table data..."
    >
      <table className={cn("w-full border-separate border-spacing-0 text-left", tableClassName)}>
        {showHeader && (
          <thead className={headerClassName}>
            <tr>
              {colDefs.map((col, idx) => {
                const headerText =
                  typeof col.header === "string" ? col.header : null;
                const isActionsCol =
                  String(col.id || "").toLowerCase().includes("action") ||
                  headerText?.toLowerCase().includes("action");

                return (
                  <th
                    key={`dt-skeleton-th-${idx}`}
                    className={cn(
                      "px-4 py-3.5 text-xs font-semibold text-white tracking-normal select-none border-b border-slate-700/60",
                      isActionsCol
                        ? "text-center !w-24 !min-w-[96px] !max-w-[96px] actions-col"
                        : "text-left",
                      headCellClassName
                    )}
                  >
                    {headerText ? (
                      headerText
                    ) : (
                      <div
                        className="h-3.5 w-20 rounded bg-slate-700/70"
                        style={{
                          background:
                            "linear-gradient(90deg, rgba(30, 41, 59, 0.8) 0%, rgba(51, 65, 85, 0.9) 50%, rgba(30, 41, 59, 0.8) 100%)",
                          backgroundSize: "200% 100%",
                          animation: "dtSkeletonShimmer 2s ease-in-out infinite",
                        }}
                      />
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
        )}
        <tbody>
          <DataTableSkeletonRows
            columns={colDefs}
            rowCount={effectiveRowCount}
            rowClassName={rowClassName}
            cellClassName={cellClassName}
          />
        </tbody>
      </table>
    </div>
  );
};

export default DataTableSkeleton;
