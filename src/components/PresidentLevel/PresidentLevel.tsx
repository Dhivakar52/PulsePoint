import { useState, useMemo, useEffect } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Eye, Check, XCircle, X } from "lucide-react";
import { DataTable } from "@/common/Datatable";
import { TableSearch } from "@/common/TableSearch";
import { Pagination } from "@/common/Pagination";
import { ActionMenu } from "@/common/ActionMenu";
import CustomPanel from "@/common/CustomPanel";
import TableToolbarActions from "@/common/TableToolbarActions";
import { exportToCsv } from "@/lib/utils";
import { Field, SelectField } from "@/components/FormPrimitives";
import { useTable } from "@/hooks/useTable";
import { MOCK_PRESIDENT_NOMINEES, type PresidentNominee } from "@/mocks/presidents.mock";
import PresidentSidePanel from "./PresidentSidePanel";

const statusColors: Record<PresidentNominee["finalStatus"], string> = {
  Winner: "bg-blue-100 text-blue-800",
  "Runner-up": "bg-gray-100 text-gray-800",
};

const entityOptions = [
  "SRMAP",
  "SRM Tech",
  "SRM Media",
  "Puthiya Thalaimurai",
  "SRM Research",
  "SRM Hospital",
  "SRM University",
  "SRM Holdings",
  "PT",
  "SRM MHS",
  "SRM Global",
];

const categoryOptions = [
  "Innovation",
  "Service Excellence",
  "Talent",
  "Customer Focus",
  "Leadership Excellence",
  "Best Innovation",
  "Clinical Impact",
  "Academic Mentor",
  "Digital Transformation",
  "Strategic Initiative",
  "Research Publications",
  "Broadcast Journalism",
  "Healthcare Technology",
  "AI Innovations",
  "International Partnership",
  "Faculty Excellence",
];

const PresidentLevel = () => {
  const [nominees] = useState<PresidentNominee[]>(MOCK_PRESIDENT_NOMINEES);
  const [selectedNominee, setSelectedNominee] = useState<PresidentNominee | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => setIsLoading(false), 300);
    return () => clearTimeout(timer);
  }, []);

  const {
    search,
    setSearch,
    isFilterOpen,
    openFilter,
    closeFilter,
    tempFilters,
    appliedFilters,
    setFilterField,
    applyFilters,
    resetFilters,
    clearSingleFilter,
    hasActiveFilters,
    paginatedData,
    totalRecords,
    currentPage,
    pageSize,
    handlePageChange,
    handlePageSizeChange,
  } = useTable<PresidentNominee>({
    data: nominees,
    searchFields: ["nominee", "entity", "category"],
    initialPageSize: 10,
    filterPredicate: (item, filters) => {
      if (filters.entity && item.entity.toLowerCase() !== filters.entity.toLowerCase()) {
        return false;
      }
      if (filters.category && item.category.toLowerCase() !== filters.category.toLowerCase()) {
        return false;
      }
      if (filters.status && item.finalStatus.toLowerCase() !== filters.status.toLowerCase()) {
        return false;
      }
      return true;
    },
  });

  const handleView = (nominee: PresidentNominee) => {
    setSelectedNominee(nominee);
    setIsDetailOpen(true);
  };

  const columns = useMemo<ColumnDef<PresidentNominee>[]>(
    () => [
      {
        accessorKey: "nominee",
        header: "Nominee",
        cell: (info) => (
          <span className="text-sm font-medium text-gray-900">{String(info.getValue())}</span>
        ),
      },
      {
        accessorKey: "entity",
        header: "Entity",
        cell: (info) => (
          <span className="text-sm text-gray-900">{String(info.getValue())}</span>
        ),
      },
      {
        accessorKey: "category",
        header: "Category",
        cell: (info) => (
          <span className="text-sm text-gray-900">{String(info.getValue())}</span>
        ),
      },
      {
        accessorKey: "consolidatedScore",
        header: "Consolidated Avg Score",
        cell: (info) => (
          <span className="text-sm font-semibold text-gray-900">{String(info.getValue())}</span>
        ),
      },
      {
        accessorKey: "presidentScore",
        header: "President Score",
        cell: (info) => (
          <span className="text-sm font-semibold text-gray-900">{String(info.getValue())}</span>
        ),
      },
      {
        accessorKey: "flag",
        header: "Flag",
        cell: (info) => (
          <span className="text-green-600 font-bold">{String(info.getValue())}</span>
        ),
      },
      {
        accessorKey: "finalStatus",
        header: "Final Status",
        cell: (info) => {
          const status = info.getValue() as PresidentNominee["finalStatus"];
          return (
            <span
              className={`px-3 py-1 rounded-full text-xs font-semibold ${statusColors[status]}`}
            >
              {status}
            </span>
          );
        },
      },
      {
        id: "actions",
        header: "Actions",
        cell: ({ row }) => {
          const nominee = row.original;
          return (
            <div className="flex items-center justify-center w-full">
              <ActionMenu
                item={nominee}
                actions={[
                  {
                    label: "View",
                    icon: <Eye className="w-4 h-4 mr-2" />,
                    onClick: () => handleView(nominee),
                  },
                  {
                    label: "Approve",
                    icon: <Check className="w-4 h-4 mr-2 text-green-600" />,
                    onClick: () => { },
                  },
                  {
                    label: "Reject",
                    icon: <XCircle className="w-4 h-4 mr-2 text-red-600" />,
                    onClick: () => { },
                    variant: "danger",
                  },
                ]}
              />
            </div>
          );
        },
      },
    ],
    []
  );

  return (
    <div className="p-6 m-5 bg-white rounded-xl shadow-md relative">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-baseline sm:items-center mb-4 gap-3">
        <div className="flex items-center gap-3">
          <h2 className="text-xl font-bold text-gray-900">Nominations for Review</h2>
          <span className="bg-slate-100 text-slate-700 text-xs px-2.5 py-0.5 rounded-full font-medium">
            {totalRecords} Records
          </span>
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <TableSearch
            value={search}
            onChange={setSearch}
            placeholder="Search Nominee / Entity / Category..."
            className="w-full sm:w-72"
            inputClassName="py-1.5"
          />
          {/* Standardized Toolbar Actions (Filter / Export / Print) */}
          <TableToolbarActions
            onOpenFilter={openFilter}
            hasActiveFilters={hasActiveFilters}
            onClearFilters={resetFilters}
            onExport={() => exportToCsv(paginatedData as unknown as Record<string, unknown>[], "president-level-nominations.csv")}
            exportTitle="Export Nominations"
          />
        </div>
      </div>

      {/* Active Filter Chips */}
      {hasActiveFilters && (
        <div className="flex flex-wrap items-center gap-1.5 mb-3">
          <span className="text-xs text-gray-500 font-medium">Filters:</span>
          {Object.entries(appliedFilters).map(([key, val]) => {
            if (!val) return null;
            return (
              <span
                key={key}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-800 border border-blue-200"
              >
                <span className="capitalize">{key}:</span>
                <span className="font-semibold">{val}</span>
                <button
                  type="button"
                  onClick={() => clearSingleFilter(key)}
                  className="hover:text-red-500 ml-0.5 cursor-pointer"
                >
                  <X size={12} />
                </button>
              </span>
            );
          })}
        </div>
      )}

      {/* Table */}
      <DataTable
        columns={columns}
        data={paginatedData}
        isLoading={isLoading}
        skeletonRows={pageSize || 10}
        headerClassName="bg-gray-100"
        headCellClassName="px-6 py-3 text-left text-sm font-semibold text-gray-600"
        cellClassName="px-6 py-3"
        rowClassName="hover:bg-gray-50 transition-colors"
      />

      {/* Pagination */}
      <div className="mt-4">
        <Pagination
          currentPage={currentPage}
          pageSize={pageSize}
          totalRecords={totalRecords}
          onPageChange={handlePageChange}
          onPageSizeChange={handlePageSizeChange}
          pageSizeOptions={[5, 10, 25, 50, 100]}
        />
      </div>

      {/* Detail Slide Panel */}
      <PresidentSidePanel
        isOpen={isDetailOpen}
        onClose={() => setIsDetailOpen(false)}
        nominee={selectedNominee}
      />

      {/* Shared CustomPanel for Filters */}
      <CustomPanel
        isOpen={isFilterOpen}
        onClose={closeFilter}
        title="Filter Nominations"
        width="400px"
        footer={
          <div className="flex items-center justify-between w-full">
            <button
              type="button"
              onClick={resetFilters}
              className="px-3.5 py-2 text-xs font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors cursor-pointer"
            >
              Reset
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={closeFilter}
                className="px-3.5 py-2 text-xs font-medium text-gray-700 border border-gray-300 hover:bg-gray-50 rounded-lg transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={applyFilters}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-blue-700 rounded-lg shadow-sm transition-colors cursor-pointer"
              >
                Apply Filters
              </button>
            </div>
          </div>
        }
      >
        <div className="space-y-4">
          <Field label="Entity">
            <SelectField
              placeholder="Select Entity"
              value={tempFilters.entity ?? ""}
              onChange={(val) => setFilterField("entity", val)}
              options={entityOptions}
            />
          </Field>
          <Field label="Category">
            <SelectField
              placeholder="Select Category"
              value={tempFilters.category ?? ""}
              onChange={(val) => setFilterField("category", val)}
              options={categoryOptions}
            />
          </Field>
          <Field label="Final Status">
            <SelectField
              placeholder="Select Status"
              value={tempFilters.status ?? ""}
              onChange={(val) => setFilterField("status", val)}
              options={["Winner", "Runner-up"]}
            />
          </Field>
        </div>
      </CustomPanel>
    </div>
  );
};

export default PresidentLevel;
