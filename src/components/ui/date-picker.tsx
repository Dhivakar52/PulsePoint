import * as React from "react";
import { isValid } from "date-fns";
import { Calendar as CalendarIcon, X } from "lucide-react";
import { useCloseOnOutsideInteraction } from "@/hooks/useCloseOnOutsideInteraction";
import { cn, parseDate, formatDateDDMMYYYY, formatToISO } from "@/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import { Calendar, type CalendarProps } from "./calendar";

export interface DatePickerProps {
  id?: string;
  value?: string | Date;
  onChange?: (dateString: string) => void;
  placeholder?: string;
  minDate?: string | Date;
  maxDate?: string | Date;
  disabled?: boolean;
  className?: string;
  allowClear?: boolean;
  required?: boolean;
  captionLayout?: CalendarProps["captionLayout"];
  startMonth?: Date;
  endMonth?: Date;
  calendarClassNames?: CalendarProps["classNames"];
}

const normalizeDay = (date: Date): Date =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate());

export function DatePicker({
  id,
  value,
  onChange,
  placeholder = "DD-MM-YYYY",
  minDate,
  maxDate,
  disabled = false,
  className,
  allowClear = false,
  captionLayout,
  startMonth,
  endMonth,
  calendarClassNames,
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const contentRef = React.useRef<HTMLDivElement>(null);

  const handleClose = React.useCallback(() => {
    setOpen(false);
  }, []);

  useCloseOnOutsideInteraction(open, handleClose, triggerRef, contentRef, id);

  // Parse value safely without timezone shifts
  const parsedDate = React.useMemo(() => parseDate(value), [value]);
  const minD = React.useMemo(() => parseDate(minDate), [minDate]);
  const maxD = React.useMemo(() => parseDate(maxDate), [maxDate]);

  const isDateDisabled = React.useCallback(
    (date: Date): boolean => {
      const normalized = normalizeDay(date);
      if (minD && normalized < normalizeDay(minD)) {
        return true;
      }
      if (maxD && normalized > normalizeDay(maxD)) {
        return true;
      }
      return false;
    },
    [minD, maxD]
  );

  const selectedDate = React.useMemo(() => {
    if (!parsedDate || isDateDisabled(parsedDate)) {
      return undefined;
    }
    return parsedDate;
  }, [parsedDate, isDateDisabled]);

  const [displayMonth, setDisplayMonth] = React.useState<Date | undefined>(
    () => selectedDate ?? minD ?? new Date()
  );

  React.useEffect(() => {
    if (open) {
      setDisplayMonth(selectedDate ?? minD ?? new Date());
    }
  }, [open, selectedDate, minD]);

  const handleSelect = (nextDate: Date | undefined) => {
    if (nextDate && isValid(nextDate)) {
      if (isDateDisabled(nextDate)) {
        return;
      }
      // Store in YYYY-MM-DD format for backend/state compatibility
      const str = formatToISO(nextDate);
      onChange?.(str);
    } else if (!allowClear && selectedDate) {
      setOpen(false);
      return;
    } else {
      onChange?.("");
    }
    setOpen(false);
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange?.("");
  };

  const formattedDisplay = parsedDate ? formatDateDDMMYYYY(parsedDate) : null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          ref={triggerRef}
          id={id}
          type="button"
          disabled={disabled}
          aria-expanded={open}
          className={cn(
            "w-full flex items-center justify-between text-left font-normal text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white hover:border-slate-400 focus:outline-none focus:ring-2 focus:ring-[#08805e]/20 focus:border-[#08805e] transition cursor-pointer shadow-xs",
            !parsedDate && "text-slate-400",
            disabled && "opacity-50 cursor-not-allowed bg-slate-50",
            className
          )}
        >
          <span className="flex items-center gap-2 truncate">
            <CalendarIcon className="h-3.5 w-3.5 text-slate-500 shrink-0" />
            <span className="truncate">{formattedDisplay || placeholder}</span>
          </span>
          {allowClear && parsedDate && !disabled && (
            <span
              role="button"
              tabIndex={0}
              onClick={handleClear}
              className="p-0.5 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-100 transition-colors ml-1"
            >
              <X className="h-3 w-3" />
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        ref={contentRef}
        className="z-[60] w-auto p-2"
        align="start"
      >
        <Calendar
          mode="single"
          selected={selectedDate}
          month={displayMonth}
          onMonthChange={setDisplayMonth}
          onSelect={handleSelect}
          disabled={isDateDisabled}
          captionLayout={captionLayout}
          startMonth={startMonth}
          endMonth={endMonth}
          classNames={calendarClassNames}
          autoFocus
        />
      </PopoverContent>
    </Popover>
  );
}

export default DatePicker;
