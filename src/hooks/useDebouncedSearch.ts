import { useEffect, useRef, useState } from 'react';

/**
 * Debounces a search input string without firing an extra update on initial mount
 * and invokes an optional reset callback (such as resetting pagination to page 1)
 * in the same state batch as the debounced value update.
 */
export function useDebouncedSearch(
  value: string,
  onDebouncedChange?: () => void,
  delayMs = 350
): string {
  const [debouncedValue, setDebouncedValue] = useState(() => value.trim());
  const prevTrimmedRef = useRef(value.trim());
  const callbackRef = useRef(onDebouncedChange);
  callbackRef.current = onDebouncedChange;

  useEffect(() => {
    const trimmed = value.trim();
    if (trimmed === prevTrimmedRef.current) return;

    const delay = trimmed === '' ? 0 : delayMs;
    const timer = window.setTimeout(() => {
      prevTrimmedRef.current = trimmed;
      callbackRef.current?.();
      setDebouncedValue(trimmed);
    }, delay);

    return () => window.clearTimeout(timer);
  }, [value, delayMs]);

  return debouncedValue;
}
