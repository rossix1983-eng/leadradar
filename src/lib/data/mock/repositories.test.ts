import { test, expect, vi } from "vitest";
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

test("addTask appends a task visible on next get", async () => {
  const [first] = await dataClient.opportunities.list();
  const before = (await dataClient.opportunities.get(first.id))?.tasks.length ?? 0;
  await dataClient.opportunities.addTask(first.id, "Relancer", "2026-06-30");
  const after = await dataClient.opportunities.get(first.id);
  expect(after?.tasks.length).toBe(before + 1);
  expect(after?.tasks.at(-1)?.title).toBe("Relancer");
});

test("setTaskDone toggles completion", async () => {
  const [first] = await dataClient.opportunities.list();
  const task = await dataClient.opportunities.addTask(first.id, "Appeler", "2026-07-01");
  const updated = await dataClient.opportunities.setTaskDone(first.id, task.id, true);
  expect(updated.done).toBe(true);
  const fetched = await dataClient.opportunities.get(first.id);
  expect(fetched?.tasks.find((t) => t.id === task.id)?.done).toBe(true);
});

test("importToCrm adds a new prospect at stage 'new' and is idempotent on sourceUrl", async () => {
  const before = (await dataClient.opportunities.list()).length;
  const opp = {
    id: "transient-1",
    username: "import_test_user",
    platform: "reddit" as const,
    messageExcerpt: "looking for a tool",
    sourceUrl: "https://example.com/import-test-unique",
    intentScore: 88,
    urgency: "high" as const,
    detectedAt: new Date().toISOString(),
    conversionProbability: 0.6,
    pipelineStage: "qualified" as const,
    tags: ["reddit"],
    notes: [],
    tasks: [],
    activities: [],
  };

  const first = await dataClient.opportunities.importToCrm(opp);
  expect(first.created).toBe(true);
  expect(first.opportunity.pipelineStage).toBe("new");
  expect(first.opportunity.id).not.toBe("transient-1");
  expect((await dataClient.opportunities.list()).length).toBe(before + 1);

  // Re-importing the same sourceUrl is a no-op.
  const second = await dataClient.opportunities.importToCrm(opp);
  expect(second.created).toBe(false);
  expect((await dataClient.opportunities.list()).length).toBe(before + 1);
});

test("discovery.analyze derives keywords from input", async () => {
  const product = await dataClient.discovery.analyze({ url: "https://acme.io" });
  expect(product.intentKeywords.length).toBeGreaterThan(0);
});

test("discovery.analyze is recorded in the products history", async () => {
  const product = await dataClient.discovery.analyze({
    url: "https://history-test.io",
  });
  const products = await dataClient.discovery.listProducts();
  expect(products.some((p) => p.id === product.id)).toBe(true);
  // Most recent first.
  expect(products[0].id).toBe(product.id);
  expect(products[0].createdAt).toBeTruthy();
});

test("discovery.rescan returns scan results", async () => {
  const product = await dataClient.discovery.analyze({ url: "https://acme.io" });
  const results = await dataClient.discovery.rescan(product.id);
  expect(results.length).toBeGreaterThan(0);
});

test("discovery.setSchedule sets and clears the scan cadence", async () => {
  const product = await dataClient.discovery.analyze({ url: "https://sched.io" });
  const scheduled = await dataClient.discovery.setSchedule(product.id, "weekly");
  expect(scheduled.scanCadence).toBe("weekly");
  expect(scheduled.nextScanAt).toBeTruthy();

  const cleared = await dataClient.discovery.setSchedule(product.id, null);
  expect(cleared.scanCadence).toBeNull();
  expect(cleared.nextScanAt).toBeNull();
});

test("competitors.swot returns the four SWOT quadrants", async () => {
  const list = await dataClient.competitors.list();
  const swot = await dataClient.competitors.swot(list[0].id);
  expect(swot.strengths.length).toBeGreaterThan(0);
  expect(swot.opportunities.length).toBeGreaterThan(0);
  expect(swot.threats.length).toBeGreaterThan(0);
  expect(Array.isArray(swot.weaknesses)).toBe(true);
});

test("dashboard.kpis returns coherent figures", async () => {
  const kpis = await dataClient.dashboard.kpis();
  expect(kpis.prospectsDetected).toBeGreaterThan(0);
  expect(kpis.averageIntentScore).toBeGreaterThanOrEqual(0);
  expect(kpis.averageIntentScore).toBeLessThanOrEqual(100);
  expect(typeof kpis.pendingReminders).toBe("number");
  expect(kpis.pendingReminders).toBeGreaterThanOrEqual(0);
});

test("settings.inviteUser adds an invited user; role/status updates persist", async () => {
  const email = `new.user.${Date.now()}@leadradar.io`;
  const invited = await dataClient.settings.inviteUser({
    name: "Nouveau Membre",
    email,
    role: "SDR",
  });
  expect(invited.status).toBe("invited");

  await dataClient.settings.setUserRole(invited.id, "Sales Manager");
  await dataClient.settings.setUserStatus(invited.id, "active");
  const users = await dataClient.settings.users();
  const fresh = users.find((u) => u.id === invited.id);
  expect(fresh?.role).toBe("Sales Manager");
  expect(fresh?.status).toBe("active");
});

test("settings.inviteUser rejects a duplicate email", async () => {
  const existing = (await dataClient.settings.users())[0];
  await expect(
    dataClient.settings.inviteUser({
      name: "Doublon",
      email: existing.email,
      role: "SDR",
    }),
  ).rejects.toThrow();
});

test("settings.createApiKey persists a key and returns the secret once", async () => {
  const before = (await dataClient.settings.apiKeys()).length;
  const { key, secret } = await dataClient.settings.createApiKey("Test key");
  expect(secret).toMatch(/^lr_live_/);
  expect(key.label).toBe("Test key");
  const after = await dataClient.settings.apiKeys();
  expect(after.length).toBe(before + 1);
  expect(after.some((k) => k.id === key.id)).toBe(true);

  await dataClient.settings.revokeApiKey(key.id);
  const afterRevoke = await dataClient.settings.apiKeys();
  expect(afterRevoke.some((k) => k.id === key.id)).toBe(false);
});

test("settings.setWebhookActive toggles persistently", async () => {
  const [hook] = await dataClient.settings.webhooks();
  const updated = await dataClient.settings.setWebhookActive(hook.id, !hook.active);
  expect(updated.active).toBe(!hook.active);
  const fetched = await dataClient.settings.webhooks();
  expect(fetched.find((h) => h.id === hook.id)?.active).toBe(!hook.active);
});

test("copilot.send replies with an assistant message", async () => {
  const reply = await dataClient.copilot.send([], "Rédige un email d'approche");
  expect(reply.role).toBe("assistant");
  expect(reply.content.length).toBeGreaterThan(0);
});

test("search filters by term across fields, ordered by intent desc", async () => {
  const results = await dataClient.opportunities.search("crm");
  for (const o of results) {
    const hay = [o.username, o.messageExcerpt, o.platform, ...o.tags]
      .join(" ")
      .toLowerCase();
    expect(hay).toContain("crm");
  }
  const scores = results.map((o) => o.intentScore);
  expect(scores).toEqual([...scores].sort((a, b) => b - a));
});

test("search with a blank query returns nothing", async () => {
  expect(await dataClient.opportunities.search("   ")).toEqual([]);
});

test("semanticSearch ranks a topically-related opportunity and drops unrelated ones", async () => {
  const all = await dataClient.opportunities.list();
  const sample = all[0];
  const query = `${sample.username} ${sample.platform}`;
  const results = await dataClient.opportunities.semanticSearch(query);
  expect(results.length).toBeGreaterThan(0);
  expect(results[0].id).toBe(sample.id);
  expect(await dataClient.opportunities.semanticSearch("zzzqqq")).toEqual([]);
});

test("exportAll returns a blob url and the full opportunity count", async () => {
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:mock-export");
  try {
    const all = await dataClient.opportunities.list();
    const res = await dataClient.opportunities.exportAll();
    expect(res.count).toBe(all.length);
    expect(res.url.startsWith("blob:")).toBe(true);
  } finally {
    vi.restoreAllMocks();
  }
});
