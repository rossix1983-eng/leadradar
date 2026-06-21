import { serializeApiKey, serializeWebhook } from "./settings.serializer";

test("apiKey: nullable lastUsedAt becomes undefined, dates are ISO", () => {
  const withUse = serializeApiKey({
    id: "k1",
    label: "x",
    prefix: "lr_live_aa",
    createdAt: new Date("2026-06-01T00:00:00Z"),
    lastUsedAt: new Date("2026-06-10T00:00:00Z"),
  } as never);
  expect(withUse.createdAt).toBe("2026-06-01T00:00:00.000Z");
  expect(withUse.lastUsedAt).toBe("2026-06-10T00:00:00.000Z");
  const noUse = serializeApiKey({
    id: "k2",
    label: "y",
    prefix: "lr_live_bb",
    createdAt: new Date("2026-06-01T00:00:00Z"),
    lastUsedAt: null,
  } as never);
  expect(noUse.lastUsedAt).toBeUndefined();
});

test("webhook: events JSON is parsed to an array", () => {
  const dto = serializeWebhook({
    id: "w1",
    url: "https://x",
    events: JSON.stringify(["a", "b"]),
    active: true,
  } as never);
  expect(dto.events).toEqual(["a", "b"]);
  expect(dto.active).toBe(true);
});
