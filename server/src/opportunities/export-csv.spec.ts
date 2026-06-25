import { opportunitiesToCsv, csvObjectKey } from "./export-csv";
import type { OpportunityDto } from "./opportunity.serializer";

function opp(over: Partial<OpportunityDto> = {}): OpportunityDto {
  return {
    id: "opp-1",
    username: "alice",
    platform: "reddit",
    messageExcerpt: "hello",
    sourceUrl: "https://x/1",
    intentScore: 80,
    urgency: "high",
    detectedAt: "2026-01-01T00:00:00.000Z",
    conversionProbability: 0.42,
    pipelineStage: "new",
    tags: ["crm", "b2b"],
    notes: [],
    tasks: [],
    activities: [],
    ...over,
  };
}

test("renders a header row and one row per opportunity, CRLF-separated", () => {
  const csv = opportunitiesToCsv([opp()]);
  const [header, row] = csv.split("\r\n");
  expect(header).toBe(
    "Utilisateur,Plateforme,Étape,Score d'intention,Urgence,Probabilité de conversion,Détecté le,Tags,Message,Source",
  );
  expect(row).toBe(
    "alice,reddit,Nouveau,80,high,42 %,2026-01-01T00:00:00.000Z,crm | b2b,hello,https://x/1",
  );
});

test("RFC-4180 escapes cells containing commas, quotes or newlines", () => {
  const csv = opportunitiesToCsv([
    opp({ messageExcerpt: 'a "quote", and comma' }),
  ]);
  expect(csv.split("\r\n")[1]).toContain('"a ""quote"", and comma"');
});

test("csvObjectKey is a sanitised, dated .csv filename", () => {
  const key = csvObjectKey(new Date("2026-06-25T12:00:00.000Z"));
  expect(key).toMatch(/^opportunites-2026-06-25-[a-z0-9]+\.csv$/);
});
