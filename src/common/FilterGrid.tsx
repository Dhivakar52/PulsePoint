import React from "react";
import { cn } from "@/lib/utils";

export interface FilterGridProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Reusable 2-column grid layout for filter sections across the application.
 * Maintains 2 equal-width columns per row on tablet/desktop viewports without
 * expanding to 3 or more columns.
 */
export const FilterGrid: React.FC<FilterGridProps> = ({
  children,
  className,
}) => (
  <div
    className={cn(
      "grid grid-cols-1 sm:grid-cols-2 gap-4 items-start [&>*]:min-w-0",
      className
    )}
  >
    {children}
  </div>
);

export default FilterGrid;
