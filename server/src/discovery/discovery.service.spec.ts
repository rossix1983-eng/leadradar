import { DiscoveryService } from "./discovery.service";

test("analyze derives keywords and a host-based ICP", async () => {
  const service = new DiscoveryService({} as never);
  const product = await service.analyze({ url: "https://acme.io" });
  expect(product.intentKeywords.length).toBeGreaterThan(0);
  expect(product.url).toBe("https://acme.io");
  expect(product.targetMarket.length).toBeGreaterThan(0);
});
