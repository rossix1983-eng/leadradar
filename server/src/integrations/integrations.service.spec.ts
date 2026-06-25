import { IntegrationsService, KNOWN_PROVIDERS } from "./integrations.service";

function makePrisma() {
  const rows = new Map<string, any>();
  return {
    integration: {
      findMany: jest.fn(async () => [...rows.values()]),
      findUnique: jest.fn(async ({ where: { id } }: any) => rows.get(id) ?? null),
      upsert: jest.fn(async ({ where: { id }, create, update }: any) => {
        const existing = rows.get(id);
        const row = existing ? { ...existing, ...update } : { ...create };
        row.updatedAt = new Date();
        rows.set(id, row);
        return row;
      }),
      update: jest.fn(async ({ where: { id }, data }: any) => {
        const row = { ...rows.get(id), ...data, updatedAt: new Date() };
        rows.set(id, row);
        return row;
      }),
    },
    __rows: rows,
  };
}

const audit = { record: jest.fn() } as any;

describe("IntegrationsService", () => {
  beforeEach(() => audit.record.mockClear());

  it("lists one DTO per known provider", async () => {
    const prisma = makePrisma();
    const svc = new IntegrationsService(prisma as any, audit);
    const list = await svc.list();
    expect(list.map((i) => i.id).sort()).toEqual([...KNOWN_PROVIDERS].sort());
    expect(list.every((i) => !("secretEnc" in i))).toBe(true);
  });

  it("encrypts on upsert, audits, and round-trips via getCredentials", async () => {
    const prisma = makePrisma();
    const svc = new IntegrationsService(prisma as any, audit);
    const dto = await svc.upsert("youtube", {
      enabled: true,
      secrets: { apiKey: "AIzaSECRET123" },
    });
    expect(dto.configured).toBe(true);
    expect(dto.maskedHint).toBe("••••T123");
    expect(audit.record).toHaveBeenCalledWith(
      "integration.update",
      expect.objectContaining({ detail: "youtube" }),
    );
    const row = prisma.__rows.get("youtube");
    expect(row.secretEnc).not.toContain("AIzaSECRET123");
    const creds = await svc.getCredentials("youtube");
    expect(creds).toEqual({ apiKey: "AIzaSECRET123" });
  });

  it("anyConfigured reflects enabled+configured rows", async () => {
    const prisma = makePrisma();
    const svc = new IntegrationsService(prisma as any, audit);
    expect(await svc.anyConfigured()).toBe(false);
    await svc.upsert("youtube", {
      enabled: true,
      secrets: { apiKey: "k123456" },
    });
    expect(await svc.anyConfigured()).toBe(true);
  });
});
