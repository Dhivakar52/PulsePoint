import * as React from "react";
import { ChevronDown } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

function useCloseOnOutsideInteraction(
  isOpen: boolean,
  onClose: () => void,
  triggerRef: React.RefObject<HTMLButtonElement | null>,
  contentRef: React.RefObject<HTMLDivElement | null>,
  triggerId?: string
) {
  React.useEffect(() => {
    if (!isOpen || typeof document === "undefined") return;

    const handleOutsidePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (contentRef.current?.contains(target)) return;
      if (
        triggerId &&
        target instanceof Element &&
        target.closest("label")?.getAttribute("for") === triggerId
      ) {
        return;
      }
      onClose();
    };

    document.addEventListener("pointerdown", handleOutsidePointerDown, true);
    return () => {
      document.removeEventListener(
        "pointerdown",
        handleOutsidePointerDown,
        true
      );
    };
  }, [isOpen, onClose, triggerRef, contentRef, triggerId]);
}

export interface MultiSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface MultiSelectProps {
  id?: string;
  options: MultiSelectOption[];
  value: string[];
  onChange: (nextValues: string[]) => void;
  placeholder?: string;
  placeholderClassName?: string;
  searchPlaceholder?: string;
  searchAriaLabel?: string;
  emptyMessage?: string;
  selectAllLabel?: string;
  disabled?: boolean;
  error?: boolean;
  className?: string;
  maxVisibleBadges?: number;
}

export function MultiSelect({
  id,
  options,
  value,
  onChange,
  placeholder = "Select...",
  placeholderClassName,
  searchPlaceholder = "Search",
  searchAriaLabel = "Search options",
  emptyMessage = "No matching categories found.",
  selectAllLabel = "Select all",
  disabled = false,
  error = false,
  className,
  maxVisibleBadges = 2,
}: MultiSelectProps) {
  const [open, setOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState("");
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const contentRef = React.useRef<HTMLDivElement>(null);

  // Deduplicate selected values and keep only valid option values
  const validOptionMap = React.useMemo(() => {
    const map = new Map<string, MultiSelectOption>();
    options.forEach((opt) => {
      if (!map.has(opt.value)) {
        map.set(opt.value, opt);
      }
    });
    return map;
  }, [options]);

  const uniqueOptions = React.useMemo(
    () => Array.from(validOptionMap.values()),
    [validOptionMap]
  );

  const selectedSet = React.useMemo(() => {
    const set = new Set<string>();
    value.forEach((v) => {
      if (validOptionMap.has(v)) {
        set.add(v);
      }
    });
    return set;
  }, [value, validOptionMap]);

  const selectableOptions = React.useMemo(
    () => uniqueOptions.filter((opt) => !opt.disabled),
    [uniqueOptions]
  );

  const filteredOptions = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return uniqueOptions;
    return uniqueOptions.filter((opt) =>
      opt.label.toLowerCase().includes(q)
    );
  }, [uniqueOptions, searchQuery]);

  const allSelected =
    selectableOptions.length > 0 &&
    selectableOptions.every((opt) => selectedSet.has(opt.value));

  const someSelected =
    !allSelected && selectableOptions.some((opt) => selectedSet.has(opt.value));

  const handleToggleOption = (optionValue: string) => {
    const next = new Set(selectedSet);
    if (next.has(optionValue)) {
      next.delete(optionValue);
    } else {
      next.add(optionValue);
    }
    // Preserve master option order and prevent duplicates
    const orderedNext = uniqueOptions
      .filter((opt) => next.has(opt.value))
      .map((opt) => opt.value);
    onChange(orderedNext);
  };

  const handleToggleSelectAll = () => {
    if (allSelected) {
      onChange([]);
      return;
    }
    onChange(selectableOptions.map((opt) => opt.value));
  };

  const handleOpenChange = React.useCallback((nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setSearchQuery("");
    }
  }, []);

  const handleClose = React.useCallback(() => {
    handleOpenChange(false);
  }, [handleOpenChange]);

  useCloseOnOutsideInteraction(open, handleClose, triggerRef, contentRef, id);

  const selectedOptions = React.useMemo(
    () => uniqueOptions.filter((opt) => selectedSet.has(opt.value)),
    [uniqueOptions, selectedSet]
  );

  const renderTriggerContent = () => {
    if (selectedOptions.length === 0) {
      return (
        <span className={cn("text-slate-400 truncate", placeholderClassName)}>
          {placeholder}
        </span>
      );
    }

    if (allSelected && uniqueOptions.length > 1) {
      return (
        <span className="text-slate-800 font-medium truncate">
          All selected ({uniqueOptions.length})
        </span>
      );
    }

    if (selectedOptions.length <= maxVisibleBadges) {
      return (
        <div className="flex items-center gap-1 overflow-hidden min-w-0">
          {selectedOptions.map((opt) => (
            <Badge
              key={opt.value}
              variant="secondary"
              className="truncate max-w-[140px]"
            >
              {opt.label}
            </Badge>
          ))}
        </div>
      );
    }

    return (
      <div className="flex items-center gap-1.5 overflow-hidden min-w-0">
        <Badge
          variant="secondary"
          className="truncate max-w-[140px]"
        >
          {selectedOptions[0].label}
        </Badge>
        <Badge variant="info" className="shrink-0">
          +{selectedOptions.length - 1} selected
        </Badge>
      </div>
    );
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          ref={triggerRef}
          id={id}
          type="button"
          disabled={disabled}
          aria-expanded={open}
          aria-haspopup="listbox"
          className={cn(
            "w-full min-h-[38px] px-3 py-1.5 flex items-center justify-between gap-2 text-left text-xs rounded-lg border bg-white transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 disabled:opacity-50 disabled:bg-slate-100 disabled:cursor-not-allowed",
            error ? "border-rose-500 focus:ring-rose-500/20 focus:border-rose-500" : "border-slate-300 hover:border-slate-400",
            className
          )}
        >
          <div className="flex-1 min-w-0 flex items-center">
            {renderTriggerContent()}
          </div>
          <ChevronDown
            className={cn(
              "h-4 w-4 shrink-0 text-slate-500 transition-transform duration-150",
              open && "rotate-180"
            )}
          />
        </button>
      </PopoverTrigger>

      <PopoverContent
        ref={contentRef}
        align="start"
        sideOffset={4}
        collisionPadding={12}
        className="z-[60] w-[var(--radix-popover-trigger-width)] min-w-[260px] p-0 rounded-lg border border-slate-200 bg-white shadow-xl"
      >
        <Command search={searchQuery} onSearchChange={setSearchQuery}>
          <CommandInput
            value={searchQuery}
            onValueChange={setSearchQuery}
            placeholder={searchPlaceholder}
            aria-label={searchAriaLabel}
          />
          <CommandList>
            {selectableOptions.length > 0 && filteredOptions.length > 0 && (
              <CommandGroup>
                <CommandItem
                  selected={allSelected}
                  onSelect={handleToggleSelectAll}
                  className="font-semibold text-slate-800 border-b border-slate-100 mb-0.5 rounded-none"
                >
                  <Checkbox
                    checked={allSelected ? true : someSelected ? "indeterminate" : false}
                    onCheckedChange={handleToggleSelectAll}
                    onClick={(e) => e.stopPropagation()}
                    aria-label={allSelected ? "Deselect all" : selectAllLabel}
                  />
                  <span className="truncate">{selectAllLabel}</span>
                </CommandItem>
              </CommandGroup>
            )}

            {filteredOptions.length === 0 ? (
              <CommandEmpty>{emptyMessage}</CommandEmpty>
            ) : (
              <CommandGroup>
                {filteredOptions.map((option) => {
                  const isSelected = selectedSet.has(option.value);
                  return (
                    <CommandItem
                      key={option.value}
                      selected={isSelected}
                      disabled={option.disabled}
                      onSelect={() => {
                        if (!option.disabled) {
                          handleToggleOption(option.value);
                        }
                      }}
                    >
                      <Checkbox
                        checked={isSelected}
                        disabled={option.disabled}
                        onCheckedChange={() => {
                          if (!option.disabled) {
                            handleToggleOption(option.value);
                          }
                        }}
                        onClick={(e) => e.stopPropagation()}
                        aria-label={option.label}
                      />
                      <span className="flex-1 truncate">{option.label}</span>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

export interface SearchableSelectProps {
  id?: string;
  options: MultiSelectOption[];
  value: string;
  onChange: (nextValue: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  searchAriaLabel?: string;
  emptyMessage?: string;
  allowClearOption?: boolean;
  clearOptionLabel?: string;
  disabled?: boolean;
  error?: boolean;
  className?: string;
}

export function SearchableSelect({
  id,
  options,
  value,
  onChange,
  placeholder = "Select",
  searchPlaceholder = "Search",
  searchAriaLabel = "Search options",
  emptyMessage = "No matching options found.",
  allowClearOption = true,
  clearOptionLabel = "Select",
  disabled = false,
  error = false,
  className,
}: SearchableSelectProps) {
  const [open, setOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState("");
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const contentRef = React.useRef<HTMLDivElement>(null);

  const uniqueOptions = React.useMemo(() => {
    const map = new Map<string, MultiSelectOption>();
    options.forEach((opt) => {
      if (!map.has(opt.value)) {
        map.set(opt.value, opt);
      }
    });
    return Array.from(map.values());
  }, [options]);

  const filteredOptions = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return uniqueOptions;
    return uniqueOptions.filter((opt) =>
      opt.label.toLowerCase().includes(q)
    );
  }, [uniqueOptions, searchQuery]);

  const selectedOption = React.useMemo(
    () => uniqueOptions.find((opt) => opt.value === value),
    [uniqueOptions, value]
  );

  const handleOpenChange = React.useCallback((nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setSearchQuery("");
    }
  }, []);

  const handleClose = React.useCallback(() => {
    handleOpenChange(false);
  }, [handleOpenChange]);

  useCloseOnOutsideInteraction(open, handleClose, triggerRef, contentRef, id);

  const handleSelectValue = (nextValue: string) => {
    onChange(nextValue);
    handleOpenChange(false);
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          ref={triggerRef}
          id={id}
          type="button"
          disabled={disabled}
          aria-expanded={open}
          aria-haspopup="listbox"
          className={cn(
            "w-full min-h-[38px] px-3 py-1.5 flex items-center justify-between gap-2 text-left text-xs rounded-lg border bg-white transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#047457]/20 focus:border-[#047457] disabled:opacity-50 disabled:bg-slate-100 disabled:cursor-not-allowed",
            open && "border-[#047457] ring-2 ring-[#047457]/20",
            error
              ? "border-rose-500 focus:ring-rose-500/20 focus:border-rose-500"
              : !open && "border-slate-300 hover:border-slate-400",
            className
          )}
        >
          <span
            className={cn(
              "flex-1 truncate",
              selectedOption ? "text-slate-800" : "text-slate-400"
            )}
          >
            {selectedOption ? selectedOption.label : placeholder}
          </span>
          <ChevronDown
            className={cn(
              "h-4 w-4 shrink-0 text-slate-500 transition-transform duration-150",
              open && "rotate-180"
            )}
          />
        </button>
      </PopoverTrigger>

      <PopoverContent
        ref={contentRef}
        align="start"
        sideOffset={4}
        collisionPadding={12}
        className="z-[60] w-[var(--radix-popover-trigger-width)] min-w-[220px] p-0 rounded-lg border border-slate-200 bg-white shadow-xl"
      >
        <Command search={searchQuery} onSearchChange={setSearchQuery}>
          <CommandInput
            value={searchQuery}
            onValueChange={setSearchQuery}
            placeholder={searchPlaceholder}
            aria-label={searchAriaLabel}
          />
          <CommandList>
            {allowClearOption && !searchQuery.trim() && (
              <CommandGroup>
                <CommandItem
                  selected={value === ""}
                  onSelect={() => handleSelectValue("")}
                  className={cn(
                    "rounded-none px-3 py-2",
                    value === ""
                      ? "bg-[#047457] text-white font-medium hover:bg-[#047457]"
                      : "text-slate-400"
                  )}
                >
                  <span className="truncate">{clearOptionLabel}</span>
                </CommandItem>
              </CommandGroup>
            )}

            {filteredOptions.length === 0 ? (
              <CommandEmpty>{emptyMessage}</CommandEmpty>
            ) : (
              <CommandGroup>
                {filteredOptions.map((option) => {
                  const isSelected = option.value === value;
                  return (
                    <CommandItem
                      key={option.value}
                      selected={isSelected}
                      disabled={option.disabled}
                      onSelect={() => {
                        if (!option.disabled) {
                          handleSelectValue(option.value);
                        }
                      }}
                      className={cn(
                        "rounded-none px-3 py-2",
                        isSelected
                          ? "bg-[#047457] text-white font-medium hover:bg-[#047457] focus-visible:bg-[#047457]"
                          : "text-slate-700 hover:bg-slate-100"
                      )}
                    >
                      <span className="flex-1 truncate">{option.label}</span>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

export default MultiSelect;
