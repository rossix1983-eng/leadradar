import { DiscoveryService } from "./discovery.service";

const integrations = {
  getCredentials: jest.fn(async () => null),
  anyConfigured: jest.fn(async () => false),
} as any;

test("analyze derives keywords and a host-based ICP", async () => {
  const prisma = { product: { create: jest.fn() } } as any;
  const service = new DiscoveryService(prisma, integrations);
  const product = await service.analyze({ url: "https://acme.io" });
  expect(product.intentKeywords.length).toBeGreaterThan(0);
  expect(product.url).toBe("https://acme.io");
  expect(product.targetMarket.length).toBeGreaterThan(0);
});

test("returns [] (no seed) when no integration is configured", async () => {
  const prisma = {
    opportunity: { findMany: jest.fn() },
    product: { create: jest.fn() },
  } as any;
  const service = new DiscoveryService(prisma, integrations);
  // HN/StackExchange are live network calls; mock fetch to return nothing.
  global.fetch = jest
    .fn()
    .mockResolvedValue({ ok: true, json: async () => ({}) });
  const out = await service.scan({ keywords: ["crm"] });
  expect(Array.isArray(out)).toBe(true);
  expect(out).toHaveLength(0);
  expect(prisma.opportunity.findMany).not.toHaveBeenCalled();
});
