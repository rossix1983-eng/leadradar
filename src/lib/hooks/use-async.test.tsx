import { renderHook, waitFor, act } from "@testing-library/react";
import { test, expect, vi } from "vitest";
import { useAsync } from "./use-async";

test("loads data and clears the loading flag", async () => {
  const { result } = renderHook(() => useAsync(() => Promise.resolve(42)));
  expect(result.current.loading).toBe(true);
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.data).toBe(42);
  expect(result.current.error).toBeNull();
});

test("captures errors", async () => {
  const { result } = renderHook(() =>
    useAsync(() => Promise.reject(new Error("boom"))),
  );
  await waitFor(() => expect(result.current.error).not.toBeNull());
  expect(result.current.error?.message).toBe("boom");
  expect(result.current.data).toBeNull();
});

test("reload re-runs the loader", async () => {
  const loader = vi.fn(() => Promise.resolve(1));
  const { result } = renderHook(() => useAsync(loader));
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(loader).toHaveBeenCalledTimes(1);
  act(() => result.current.reload());
  await waitFor(() => expect(loader).toHaveBeenCalledTimes(2));
});
