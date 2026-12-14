import React from "react";
import { AlertCircle, Inbox, Loader2, RefreshCw } from "lucide-react";
import { Badge, type BadgeVariant } from "@/components/ui/badge";

export interface RecordDetailField {
  label: string;
  value?: string | number | null;
  mono?: boolean;
  fullWidth?: boolean;
  badgeVariant?: BadgeVariant;
}

export interface RecordDetailPanelContentProps {
  sectionTitle?: string;
  subtitle?: string;
  fields?: RecordDetailField[];
  isLoading: boolean;
  error: string | null;
  isEmpty: boolean;
  emptyMessage?: string;
  onRetry?: () => void;
  children?: React.ReactNode;
}

/**
 * Reusable loading / error / empty / field-grid body rendered inside CustomPanel
 * so detail panels across modules share consistent spacing, badges, and states.
 */
export const RecordDetailPanelContent: React.FC<
  RecordDetailPanelContentProps
> = ({
  sectionTitle,
  subtitle,
  fields = [],
  isLoading,
  error,
  isEmpty,
  emptyMessage = "No matching record details found.",
  onRetry,
  children,
}) => {
  if (isLoading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex flex-col items-center justify-center py-16 px-4 text-center"
      >
        <Loader2 className="h-7 w-7 animate-spin text-[#08805e] mb-3" />
        <p className="text-xs font-semibold text-slate-700">
          Loading details...
        </p>
        <p className="text-[11px] text-slate-500 mt-1">
          Retrieving the selected record information.
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="rounded-lg border border-rose-200 bg-rose-50/70 p-5 text-center space-y-3"
      >
        <div className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-rose-100 text-rose-600">
          <AlertCircle className="h-5 w-5" />
        </div>
        <div>
          <p className="text-xs font-semibold text-rose-800">
            Failed to load record details
          </p>
          <p className="text-[11px] text-rose-700 mt-1">{error}</p>
        </div>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white border border-rose-300 text-rose-700 hover:bg-rose-50 text-xs font-semibold transition cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </button>
        )}
      </div>
    );
  }

  if (isEmpty) {
    return (
      <div className="flex flex-col items-center justify-center py-16 px-4 text-center rounded-lg border border-dashed border-slate-200 bg-slate-50/50">
        <Inbox className="h-8 w-8 text-slate-300 mb-2.5" />
        <p className="text-xs font-medium text-slate-600">{emptyMessage}</p>
      </div>
    );
  }

  if (children) {
    return <>{children}</>;
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
      {sectionTitle && (
        <div className="flex items-center justify-between px-4 py-3 bg-slate-50/80 border-b border-slate-200">
          <h3 className="text-xs font-semibold text-slate-800">
            <span className="text-[#08805e]">{sectionTitle}</span>
            {subtitle ? ` - ${subtitle}` : ""}
          </h3>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4">
        {fields.map((field) => {
          const displayVal =
            field.value !== undefined &&
            field.value !== null &&
            String(field.value).trim() !== ""
              ? String(field.value)
              : "-";

          return (
            <div
              key={field.label}
              className={`rounded-md border border-slate-100 bg-slate-50/50 px-3 py-2.5 flex flex-col items-start gap-1${
                field.fullWidth ? " sm:col-span-2" : ""
              }`}
            >
              <span className="text-[11px] font-medium text-slate-500">
                {field.label}
              </span>
              {field.badgeVariant ? (
                <Badge variant={field.badgeVariant}>{displayVal}</Badge>
              ) : (
                <span
                  className={`text-xs font-semibold text-slate-800 break-words ${
                    field.mono ? "font-mono" : ""
                  }`}
                  title={displayVal}
                >
                  {displayVal}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
