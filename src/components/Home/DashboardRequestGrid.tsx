import React from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { ChevronRight, Search } from 'lucide-react';
import type Nomination from '@/dataTypes/nomination';
import { DataTable } from '@/common/Datatable';
import { Pagination } from '@/common/Pagination';

export interface DashboardRequestGridProps {
  title: string;
  icon: React.ReactNode;
  iconContainerClassName?: string;
  totalRecords: number;
  search: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder: string;
  searchFocusClassName?: string;
  viewAllLabel?: string;
  onViewAll?: () => void;
  columns: ColumnDef<Nomination>[];
  data: Nomination[];
  isLoading: boolean;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  emptyMessage: string;
}

export const DashboardRequestGrid: React.FC<DashboardRequestGridProps> = ({
  title,
  icon,
  iconContainerClassName = 'bg-rose-50 text-rose-600',
  totalRecords,
  search,
  onSearchChange,
  searchPlaceholder,
  searchFocusClassName = 'focus:ring-blue-500/20 focus:border-blue-500',
  viewAllLabel,
  onViewAll,
  columns,
  data,
  isLoading,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  emptyMessage,
}) => {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${iconContainerClassName}`}>
            {icon}
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-base font-bold text-slate-900">{title}</h2>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                {totalRecords} Requests
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 w-3.5 h-3.5 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder={searchPlaceholder}
              className={`pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 w-44 sm:w-56 transition ${searchFocusClassName}`}
            />
          </div>
          {viewAllLabel && onViewAll && (
            <button
              type="button"
              onClick={onViewAll}
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition flex items-center gap-1 cursor-pointer"
            >
              <span>{viewAllLabel}</span>
              <ChevronRight size={14} />
            </button>
          )}
        </div>
      </div>

      <DataTable
        columns={columns}
        data={data}
        isLoading={isLoading}
        skeletonRows={pageSize || 5}
        emptyMessage={emptyMessage}
        tableClassName="tbl"
        headerClassName="bg-[#0B132B]"
        headCellClassName="text-xs font-semibold text-white tracking-normal py-3.5 px-4"
        cellClassName="py-3.5 px-4 text-xs border-b border-slate-100"
        rowClassName="hover:bg-slate-50/80 transition"
      />

      <div className="px-6 pb-4">
        <Pagination
          currentPage={page}
          pageSize={pageSize}
          totalRecords={totalRecords}
          onPageChange={onPageChange}
          onPageSizeChange={(newSize) => {
            onPageSizeChange(newSize);
            onPageChange(1);
          }}
          pageSizeOptions={[5, 10, 25, 50, 100]}
        />
      </div>
    </div>
  );
};
