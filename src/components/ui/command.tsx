import * as React from "react";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

interface CommandContextValue {
  search: string;
  setSearch: (value: string) => void;
}

const CommandContext = React.createContext<CommandContextValue>({
  search: "",
  setSearch: () => { },
});

export interface CommandProps extends React.HTMLAttributes<HTMLDivElement> {
  search?: string;
  onSearchChange?: (value: string) => void;
}

const Command = React.forwardRef<HTMLDivElement, CommandProps>(
  ({ className, search: controlledSearch, onSearchChange, children, ...props }, ref) => {
    const [internalSearch, setInternalSearch] = React.useState("");
    const search = controlledSearch !== undefined ? controlledSearch : internalSearch;
    const setSearch = React.useCallback(
      (value: string) => {
        if (controlledSearch === undefined) {
          setInternalSearch(value);
        }
        onSearchChange?.(value);
      },
      [controlledSearch, onSearchChange]
    );

    return (
      <CommandContext.Provider value={{ search, setSearch }}>
        <div
          ref={ref}
          className={cn(
            "flex h-full w-full flex-col overflow-hidden rounded-lg bg-white text-slate-800",
            className
          )}
          {...props}
        >
          {children}
        </div>
      </CommandContext.Provider>
    );
  }
);
Command.displayName = "Command";

export interface CommandInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "value"> {
  value?: string;
  onValueChange?: (value: string) => void;
  allowClear?: boolean;
}

const CommandInput = React.forwardRef<HTMLInputElement, CommandInputProps>(
  ({ className, value, onValueChange, allowClear = true, placeholder = "Search...", ...props }, ref) => {
    const ctx = React.useContext(CommandContext);
    const currentValue = value !== undefined ? value : ctx.search;

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const next = e.target.value;
      if (value === undefined) {
        ctx.setSearch(next);
      }
      onValueChange?.(next);
    };

    const handleClear = () => {
      if (value === undefined) {
        ctx.setSearch("");
      }
      onValueChange?.("");
    };

    return (
      <div className="p-2 border-b border-slate-100">
        <div className="relative flex items-center border border-slate-300 rounded-md bg-white transition">
          <Search className="ml-2.5 h-3.5 w-3.5 shrink-0 text-slate-400 pointer-events-none" />
          <input
            ref={ref}
            type="text"
            value={currentValue}
            onChange={handleChange}
            placeholder={placeholder}
            className={cn(
              "command-search-input flex h-8 w-full bg-transparent px-2 py-1 text-xs text-slate-800 placeholder:text-slate-400 border-0 focus:outline-none focus-visible:outline-none focus-visible:outline-transparent focus-visible:ring-0 disabled:cursor-not-allowed disabled:opacity-50",
              className
            )}
            {...props}
          />
          {allowClear && currentValue && (
            <button
              type="button"
              onClick={handleClear}
              className="px-2 py-1 text-slate-500 hover:text-slate-800 border-l border-slate-200 cursor-pointer transition-colors"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    );
  }
);
CommandInput.displayName = "CommandInput";

const CommandList = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    role="listbox"
    className={cn("max-h-56 overflow-y-auto overflow-x-hidden p-1", className)}
    {...props}
  />
));
CommandList.displayName = "CommandList";

const CommandEmpty = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("py-5 text-center text-xs text-slate-400", className)}
    {...props}
  />
));
CommandEmpty.displayName = "CommandEmpty";

const CommandGroup = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement> & { heading?: string }
>(({ className, heading, children, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("overflow-hidden text-slate-800", className)}
    {...props}
  >
    {heading && (
      <div className="px-2 py-1 text-[11px] font-semibold text-slate-500">
        {heading}
      </div>
    )}
    {children}
  </div>
));
CommandGroup.displayName = "CommandGroup";

export interface CommandItemProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onSelect"> {
  onSelect?: () => void;
  selected?: boolean;
}

const CommandItem = React.forwardRef<HTMLButtonElement, CommandItemProps>(
  ({ className, onSelect, selected, onClick, children, ...props }, ref) => (
    <button
      ref={ref}
      type="button"
      role="option"
      aria-selected={Boolean(selected)}
      onClick={(e) => {
        onClick?.(e);
        onSelect?.();
      }}
      className={cn(
        "relative flex w-full cursor-pointer select-none items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-xs text-slate-700 outline-none transition-colors hover:bg-slate-100 focus-visible:bg-slate-100 disabled:pointer-events-none disabled:opacity-50",
        className
      )}
      {...props}
    >
      {children}
    </button>
  )
);
CommandItem.displayName = "CommandItem";

export {
  Command,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
};
