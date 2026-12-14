import React from "react";
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export interface TruncatedTextProps {
  text?: string | null;
  fallback?: string;
  maxWidthClassName?: string;
  className?: string;
  side?: "top" | "bottom";
}

export const TruncatedText: React.FC<TruncatedTextProps> = ({
  text,
  fallback = "-",
  maxWidthClassName = "max-w-[180px]",
  className,
  side = "top",
}) => {
  const normalized = text?.trim() ?? "";

  if (!normalized || normalized === fallback) {
    return (
      <span className={cn("text-xs text-slate-400", className)}>
        {fallback}
      </span>
    );
  }

  return (
    <Tooltip
      content={text}
      onlyWhenTruncated
      side={side}
      triggerClassName={cn("max-w-full align-middle", maxWidthClassName)}
    >
      <span
        className={cn(
          "block w-full truncate text-xs text-slate-700",
          maxWidthClassName,
          className
        )}
      >
        {text}
      </span>
    </Tooltip>
  );
};
