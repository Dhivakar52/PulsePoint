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

  const isActiveSelected = Boolean(modifiers.selected) && !modifiers.disabled;

  return (
    <button
      ref={ref}
      data-selected-single={
        isActiveSelected &&
        !modifiers.range_start &&
        !modifiers.range_end &&
        !modifiers.range_middle
      }
      className={cn(
        "h-8 w-8 p-0 font-normal rounded-lg transition-colors flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-emerald-700/30",
        modifiers.disabled
          ? "text-slate-300 opacity-35 cursor-not-allowed hover:bg-transparent"
          : isActiveSelected
            ? "bg-emerald-700 text-white font-semibold shadow-xs hover:bg-emerald-800 hover:text-white cursor-pointer"
            : modifiers.today
              ? "font-bold text-emerald-700 border border-emerald-700/40 hover:bg-slate-100 cursor-pointer"
              : modifiers.outside
                ? "text-slate-300 opacity-40 hover:text-slate-400 hover:bg-transparent cursor-pointer"
                : "text-slate-700 hover:bg-slate-100 cursor-pointer",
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
  captionLayout = "label",
  ...props
}: CalendarProps) {
  const defaultClassNames = getDefaultClassNames();

  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      captionLayout={captionLayout}
      className={cn("p-2 font-sans select-none", className)}
      classNames={{
        root: `${defaultClassNames.root} relative`,
        months: "flex flex-col sm:flex-row gap-4",
        month: "space-y-3",
        month_caption: "flex justify-center items-center h-8 relative px-9",
        caption_label: cn(
          "select-none",
          captionLayout === "label"
            ? "text-sm font-semibold text-slate-800 tracking-tight"
            : "font-medium text-xs text-slate-800 rounded-md pl-2 pr-1.5 flex items-center gap-1 h-7 whitespace-nowrap [&>svg]:text-slate-500 [&>svg]:size-3.5"
        ),
        dropdowns: "flex items-center justify-center gap-1.5 h-8",
        dropdown_root:
          "relative inline-flex items-center rounded-md border border-slate-200 bg-white shadow-2xs hover:bg-slate-50 transition-colors cursor-pointer focus-within:border-emerald-700 focus-within:ring-2 focus-within:ring-emerald-700/20",
        dropdown:
          "absolute inset-0 opacity-0 appearance-none w-full h-full cursor-pointer z-10",
        nav: "flex items-center gap-1",
        button_previous: cn(
          "absolute left-0 top-0 z-10 h-8 w-8 bg-transparent p-0 flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer aria-[disabled=true]:opacity-35 aria-[disabled=true]:pointer-events-none"
        ),
        button_next: cn(
          "absolute right-0 top-0 z-10 h-8 w-8 bg-transparent p-0 flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer aria-[disabled=true]:opacity-35 aria-[disabled=true]:pointer-events-none"
        ),
        month_grid: `${defaultClassNames.month_grid} w-full border-collapse space-y-1`,
        weekdays: "flex justify-between w-full mb-1 border-b border-slate-100 pb-1.5",
        weekday: "text-slate-400 font-medium text-[11px] uppercase tracking-wider text-center w-8",
        week: "flex justify-between w-full mt-1",
        day: "h-8 w-8 text-center text-xs p-0 relative flex items-center justify-center font-normal",
        day_button: "",
        selected: "",
        today: "",
        outside: "",
        disabled: "",
        range_start: "rounded-l-lg bg-emerald-700 text-white",
        range_end: "rounded-r-lg bg-emerald-700 text-white",
        range_middle: "bg-emerald-50 text-emerald-900 rounded-none",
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
