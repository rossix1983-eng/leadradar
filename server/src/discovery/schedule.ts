// Pure scheduling logic for recurring Buyer Discovery scans. A saved Product
// can carry a cadence; the scheduler periodically runs the products whose next
// run is due. Keeping this dependency-free makes the timing fully testable.

export const CADENCES = ["daily", "weekly"] as const;
export type Cadence = (typeof CADENCES)[number];

const DAY_MS = 86_400_000;

export function isValidCadence(value: unknown): value is Cadence {
  return typeof value === "string" && (CADENCES as readonly string[]).includes(value);
}

export function cadenceMs(cadence: string): number | null {
  if (cadence === "daily") return DAY_MS;
  if (cadence === "weekly") return 7 * DAY_MS;
  return null;
}

export function computeNextRun(cadence: string, from: Date = new Date()): Date | null {
  const ms = cadenceMs(cadence);
  return ms === null ? null : new Date(from.getTime() + ms);
}

interface SchedulableProduct {
  scanCadence: string | null;
  nextScanAt: Date | string | null;
}

// Scheduled products whose next run is at or before `now`.
export function dueProducts<T extends SchedulableProduct>(
  products: T[],
  now: Date = new Date(),
): T[] {
  return products.filter((p) => {
    if (!p.scanCadence || !p.nextScanAt) return false;
    return new Date(p.nextScanAt).getTime() <= now.getTime();
  });
}
