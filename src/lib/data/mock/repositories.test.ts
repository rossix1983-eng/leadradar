import { test, expect } from "vitest";
import { dataClient } from "@/lib/data";

test("opportunities.list returns seeded prospects", async () => {
  const list = await dataClient.opportunities.list();
  expect(list.length).toBeGreaterThanOrEqual(24);
});

test("updateStage changes stage and is reflected on next get", async () => {
  const [first] = await dataClient.opportunities.list();
  const updated = await dataClient.opportunities.updateStage(first.id, "won");
  expect(updated.pipelineStage).toBe("won");
  const fetched = await dataClient.opportunities.get(first.id);
  expect(fetched?.pipelineStage).toBe("won");
});

test("addNote appends a note returned on next get", async () => {
  const [first] = await dataClient.opportunities.list();
  const before = (await dataClient.opportunities.get(first.id))?.notes.length ?? 0;
  await dataClient.opportunities.addNote(first.id, "Note de test");
  const after = await dataClient.opportunities.get(first.id);
  expect(after?.notes.length).toBe(before + 1);
  expect(after?.notes.at(-1)?.body).toBe("Note de test");
});

test("list returns clones — mutating a result does not corrupt the store", async () => {
  const list = await dataClient.opportunities.list();
  list[0].intentScore = -999;
  const again = await dataClient.opportunities.list();
  expect(again[0].intentScore).not.toBe(-999);
});

test("discovery.analyze derives keywords from input", async () => {
  const product = await dataClient.discovery.analyze({ url: "https://acme.io" });
  expect(product.intentKeywords.length).toBeGreaterThan(0);
});

test("dashboard.kpis returns coherent figures", async () => {
  const kpis = await dataClient.dashboard.kpis();
  expect(kpis.prospectsDetected).toBeGreaterThan(0);
  expect(kpis.averageIntentScore).toBeGreaterThanOrEqual(0);
  expect(kpis.averageIntentScore).toBeLessThanOrEqual(100);
});

test("copilot.send replies with an assistant message", async () => {
  const reply = await dataClient.copilot.send([], "Rédige un email d'approche");
  expect(reply.role).toBe("assistant");
  expect(reply.content.length).toBeGreaterThan(0);
});
