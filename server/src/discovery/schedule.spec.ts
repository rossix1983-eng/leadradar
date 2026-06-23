import {
  CADENCES,
  isValidCadence,
  cadenceMs,
  computeNextRun,
  dueProducts,
} from "./schedule";

const NOW = new Date("2026-06-23T12:00:00.000Z");

describe("isValidCadence", () => {
  test("accepts the known cadences", () => {
    for (const c of CADENCES) expect(isValidCadence(c)).toBe(true);
  });
  test("rejects anything else", () => {
    expect(isValidCadence("hourly")).toBe(false);
    expect(isValidCadence(null)).toBe(false);
    expect(isValidCadence(undefined)).toBe(false);
  });
});

describe("cadenceMs", () => {
  test("maps daily and weekly to milliseconds", () => {
    expect(cadenceMs("daily")).toBe(86_400_000);
    expect(cadenceMs("weekly")).toBe(7 * 86_400_000);
  });
  test("returns null for an invalid cadence", () => {
    expect(cadenceMs("nope")).toBeNull();
  });
});

describe("computeNextRun", () => {
  test("adds the cadence interval to the reference time", () => {
    expect(computeNextRun("daily", NOW)?.toISOString()).toBe(
      "2026-06-24T12:00:00.000Z",
    );
    expect(computeNextRun("weekly", NOW)?.toISOString()).toBe(
      "2026-06-30T12:00:00.000Z",
    );
  });
  test("returns null when the cadence is invalid", () => {
    expect(computeNextRun("nope", NOW)).toBeNull();
  });
});

describe("dueProducts", () => {
  const products = [
    { id: "a", scanCadence: "daily", nextScanAt: "2026-06-23T11:00:00.000Z" }, // due
    { id: "b", scanCadence: "weekly", nextScanAt: "2026-06-24T11:00:00.000Z" }, // future
    { id: "c", scanCadence: null, nextScanAt: "2026-01-01T00:00:00.000Z" }, // not scheduled
    { id: "d", scanCadence: "daily", nextScanAt: null }, // never computed
  ];

  test("returns only scheduled products whose next run is past", () => {
    expect(dueProducts(products, NOW).map((p) => p.id)).toEqual(["a"]);
  });

  test("treats a non-future nextScanAt as due (exact boundary)", () => {
    const boundary = [
      { id: "x", scanCadence: "daily", nextScanAt: NOW.toISOString() },
    ];
    expect(dueProducts(boundary, NOW).map((p) => p.id)).toEqual(["x"]);
  });
});
