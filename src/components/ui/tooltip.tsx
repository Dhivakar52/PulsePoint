import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

export interface TooltipProps {
  content: React.ReactNode;
  children: React.ReactNode;
  side?: "top" | "bottom";
  onlyWhenTruncated?: boolean;
  disabled?: boolean;
  className?: string;
  triggerClassName?: string;
}

interface TooltipCoords {
  top: number;
  left: number;
  arrowLeft: number;
  placement: "top" | "bottom";
}

export const Tooltip: React.FC<TooltipProps> = ({
  content,
  children,
  side = "top",
  onlyWhenTruncated = false,
  disabled = false,
  className,
  triggerClassName,
}) => {
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<TooltipCoords | null>(null);

  const hasContent =
    content !== null &&
    content !== undefined &&
    (typeof content !== "string" || content.trim().length > 0);

  const isTargetTruncated = useCallback(() => {
    const triggerEl = triggerRef.current;
    if (!triggerEl) return false;

    const firstChild = triggerEl.firstElementChild as HTMLElement | null;
    if (firstChild && firstChild.scrollWidth > firstChild.clientWidth) {
      return true;
    }

    return triggerEl.scrollWidth > triggerEl.clientWidth;
  }, []);

  const updatePosition = useCallback(() => {
    const triggerEl = triggerRef.current;
    const tooltipEl = tooltipRef.current;
    if (!triggerEl || !tooltipEl) return;

    const triggerRect = triggerEl.getBoundingClientRect();
    const tooltipRect = tooltipEl.getBoundingClientRect();
    const viewportMargin = 12;
    const gap = 8;

    const preferredTop = triggerRect.top - tooltipRect.height - gap;
    const preferredBottom = triggerRect.bottom + gap;

    let placement: "top" | "bottom" = side;
    if (side === "top" && preferredTop < viewportMargin) {
      placement =
        preferredBottom + tooltipRect.height <=
        window.innerHeight - viewportMargin
          ? "bottom"
          : "top";
    } else if (
      side === "bottom" &&
      preferredBottom + tooltipRect.height >
        window.innerHeight - viewportMargin &&
      preferredTop >= viewportMargin
    ) {
      placement = "top";
    }

    const rawTop = placement === "top" ? preferredTop : preferredBottom;
    const maxTop = Math.max(
      viewportMargin,
      window.innerHeight - tooltipRect.height - viewportMargin
    );
    const top = Math.max(viewportMargin, Math.min(rawTop, maxTop));

    const triggerCenterX = triggerRect.left + triggerRect.width / 2;
    const rawLeft = triggerCenterX - tooltipRect.width / 2;
    const maxLeft = Math.max(
      viewportMargin,
      window.innerWidth - tooltipRect.width - viewportMargin
    );
    const left = Math.max(viewportMargin, Math.min(rawLeft, maxLeft));

    const arrowLeft = Math.max(
      12,
      Math.min(tooltipRect.width - 12, triggerCenterX - left)
    );

    setCoords({ top, left, arrowLeft, placement });
  }, [side]);

  const handleOpen = useCallback(() => {
    if (disabled || !hasContent) return;
    if (onlyWhenTruncated && !isTargetTruncated()) {
      setOpen(false);
      return;
    }
    setOpen(true);
  }, [disabled, hasContent, onlyWhenTruncated, isTargetTruncated]);

  const handleClose = useCallback(() => {
    setOpen(false);
    setCoords(null);
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, content, updatePosition]);

  useEffect(() => {
    if (!open) return;

    const handleViewportChange = () => {
      handleClose();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        handleClose();
      }
    };

    window.addEventListener("scroll", handleViewportChange, true);
    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("scroll", handleViewportChange, true);
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, handleClose]);

  return (
    <>
      <span
        ref={triggerRef}
        onMouseEnter={handleOpen}
        onMouseLeave={handleClose}
        onFocus={handleOpen}
        onBlur={handleClose}
        className={cn("inline-flex max-w-full min-w-0", triggerClassName)}
      >
        {children}
      </span>
      {open &&
        hasContent &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={tooltipRef}
            role="tooltip"
            style={{
              top: coords ? `${coords.top}px` : "-9999px",
              left: coords ? `${coords.left}px` : "-9999px",
            }}
            className={cn(
              "fixed z-[80] max-w-xs sm:max-w-sm rounded-lg border border-slate-700/80 bg-slate-900 px-3 py-2 text-xs leading-relaxed text-white shadow-xl break-words whitespace-normal pointer-events-none transition-opacity duration-100",
              coords ? "opacity-100" : "opacity-0",
              className
            )}
          >
            <div className="relative">{content}</div>
            {coords && (
              <span
                aria-hidden="true"
                style={{ left: `${coords.arrowLeft}px` }}
                className={cn(
                  "absolute h-2 w-2 -translate-x-1/2 rotate-45 border-slate-700/80 bg-slate-900",
                  coords.placement === "top"
                    ? "-bottom-1 border-r border-b"
                    : "-top-1 border-l border-t"
                )}
              />
            )}
          </div>,
          document.body
        )}
    </>
  );
};
