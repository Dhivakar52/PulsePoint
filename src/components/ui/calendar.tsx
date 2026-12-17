import * as React from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { DayButton, DayPicker, getDefaultClassNames } from "react-day-picker";
import { cn } from "@/lib/utils";

export type CalendarProps = React.ComponentProps<typeof DayPicker>;

function CalendarDayButton({
  className,
  day,
  modifiers,
  ...props
}: React.ComponentProps<typeof DayButton>) {
  void day;
  const ref = React.useRef<HTMLButtonElement>(null);

  React.useEffect(() => {
    if (modifiers.focused) {
      ref.current?.focus();
    }
  }, [modifiers.focused]);

  const isSelected = Boolean(modifiers.selected) && !modifiers.disabled;
  const isRangeStart = Boolean(modifiers.range_start) && !modifiers.disabled;
  const isRangeEnd = Boolean(modifiers.range_end) && !modifiers.disabled;
  const isRangeMiddle = Boolean(modifiers.range_middle) && !modifiers.disabled;
  const isSingleSelected = isSelected && !isRangeStart && !isRangeEnd && !isRangeMiddle;

  return (
    <button
      ref={ref}
      type="button"
      data-selected-single={isSingleSelected}
      className={cn(
        "h-8 w-8 p-0 text-xs font-normal transition-all flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-[#047457]/30",
        modifiers.disabled
          ? "text-slate-300 opacity-40 cursor-not-allowed hover:bg-transparent rounded-lg"
          : isSingleSelected || isRangeStart || isRangeEnd
            ? "bg-[#047457] text-white font-semibold shadow-xs hover:bg-[#036048] hover:text-white cursor-pointer rounded-lg"
            : isRangeMiddle
              ? "bg-emerald-50 text-emerald-900 font-medium hover:bg-emerald-100 cursor-pointer rounded-none"
              : modifiers.today
                ? "font-bold text-[#047457] bg-emerald-50/70 border border-[#047457]/40 hover:bg-emerald-100/70 cursor-pointer rounded-lg"
                : modifiers.outside
                  ? "text-slate-300 opacity-50 hover:text-slate-500 hover:bg-slate-50 cursor-pointer rounded-lg"
                  : "text-slate-700 hover:bg-slate-100 hover:text-slate-900 cursor-pointer rounded-lg",
        className
      )}
      {...props}
    />
  );
}

function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  captionLayout = "dropdown",
  startMonth,
  endMonth,
  ...props
}: CalendarProps) {
  const defaultClassNames = getDefaultClassNames();
  const currentYear = new Date().getFullYear();
  const resolvedStartMonth = startMonth ?? new Date(currentYear - 10, 0, 1);
  const resolvedEndMonth = endMonth ?? new Date(currentYear + 5, 11, 31);

  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      captionLayout={captionLayout}
      startMonth={resolvedStartMonth}
      endMonth={resolvedEndMonth}
      className={cn("p-1.5 font-sans select-none", className)}
      classNames={{
        root: `${defaultClassNames.root} relative w-fit`,
        months: "flex flex-col sm:flex-row gap-4 relative",
        month: "space-y-3 w-[252px]",
        month_caption: "flex justify-center items-center h-8 relative px-9",
        caption_label: cn(
          "select-none",
          captionLayout === "label"
            ? "text-sm font-semibold text-slate-800 tracking-tight"
            : "font-semibold text-xs text-slate-700 rounded-md pl-2 pr-1.5 flex items-center gap-1 h-7 whitespace-nowrap [&>svg]:text-slate-400 [&>svg]:size-3.5"
        ),
        dropdowns: "flex items-center justify-center gap-1.5 h-8",
        dropdown_root:
          "relative inline-flex items-center rounded-lg border border-slate-200 bg-slate-50/80 hover:bg-white hover:border-slate-300 transition-colors cursor-pointer focus-within:border-[#047457] focus-within:ring-2 focus-within:ring-[#047457]/20",
        dropdown:
          "absolute inset-0 opacity-0 appearance-none w-full h-full cursor-pointer z-10",
        months_dropdown: "cursor-pointer",
        years_dropdown: "cursor-pointer",
        nav: "flex items-center justify-between absolute inset-x-0 top-0 h-8 pointer-events-none z-10",
        button_previous: cn(
          "pointer-events-auto h-7 w-7 bg-white border border-slate-200/80 p-0 flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-lg shadow-2xs transition-colors cursor-pointer aria-[disabled=true]:opacity-35 aria-[disabled=true]:pointer-events-none"
        ),
        button_next: cn(
          "pointer-events-auto h-7 w-7 bg-white border border-slate-200/80 p-0 flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-lg shadow-2xs transition-colors cursor-pointer aria-[disabled=true]:opacity-35 aria-[disabled=true]:pointer-events-none"
        ),
        month_grid: `${defaultClassNames.month_grid} w-full border-collapse`,
        weekdays: "grid grid-cols-7 border-b border-slate-100 pb-1.5 mb-1",
        weekday:
          "text-slate-400 font-semibold text-[11px] uppercase tracking-wider text-center h-6 flex items-center justify-center bg-transparent",
        weeks: "block space-y-0.5",
        week: "grid grid-cols-7 gap-y-0.5",
        day: "h-8 w-9 text-center text-xs p-0 relative flex items-center justify-center font-normal",
        day_button: "",
        selected: "",
        today: "",
        outside: "",
        disabled: "",
        range_start: "bg-emerald-50/80 rounded-l-lg",
        range_end: "bg-emerald-50/80 rounded-r-lg",
        range_middle: "bg-emerald-50/80",
        hidden: "invisible",
        ...classNames,
      }}
      components={{
        Chevron: ({ className: chevronClassName, orientation }) => {
          if (orientation === "left") {
            return <ChevronLeft className={cn("h-4 w-4", chevronClassName)} />;
          }
          if (orientation === "right") {
            return <ChevronRight className={cn("h-4 w-4", chevronClassName)} />;
          }
          return <ChevronDown className={cn("h-3.5 w-3.5", chevronClassName)} />;
        },
        DayButton: CalendarDayButton,
      }}
      {...props}
    />
  );
}
Calendar.displayName = "Calendar";

export { Calendar };
