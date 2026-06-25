"use client";

import { useEffect, useState } from "react";

// Returns `value` after it has stopped changing for `delayMs`. Trailing-edge:
// rapid changes reset the timer, so consumers act at most once per pause.
export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(id);
  }, [value, delayMs]);
  return debounced;
}
