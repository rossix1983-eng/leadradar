import { test, expect, vi, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useDebouncedValue } from "./use-debounced-value";

afterEach(() => vi.useRealTimers());

test("returns the latest value only after the delay elapses", () => {
  vi.useFakeTimers();
  const { result, rerender } = renderHook(
    ({ v }) => useDebouncedValue(v, 300),
    { initialProps: { v: "a" } },
  );
  expect(result.current).toBe("a");

  rerender({ v: "ab" });
  rerender({ v: "abc" });
  expect(result.current).toBe("a"); // not yet

  act(() => vi.advanceTimersByTime(300));
  expect(result.current).toBe("abc"); // latest, once
});
