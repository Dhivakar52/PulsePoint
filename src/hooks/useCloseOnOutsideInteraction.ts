import * as React from "react";

/**
 * Closes a controlled popover when a pointer interaction occurs outside its
 * trigger button, associated <label htmlFor={triggerId}>, and popover content.
 */
export function useCloseOnOutsideInteraction(
  isOpen: boolean,
  onClose: () => void,
  triggerRef: React.RefObject<HTMLElement | null>,
  contentRef: React.RefObject<HTMLElement | null>,
  triggerId?: string
): void {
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
