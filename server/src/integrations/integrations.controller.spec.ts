import { IntegrationsController } from "./integrations.controller";

describe("IntegrationsController", () => {
  const svc = {
    list: jest.fn(async () => []),
    anyConfigured: jest.fn(async () => true),
    upsert: jest.fn(async () => ({ id: "youtube" })),
    test: jest.fn(async () => ({ ok: true, message: "ok" })),
    remove: jest.fn(async () => ({ id: "youtube" })),
  };
  const ctrl = new IntegrationsController(svc as any);

  it("status returns anyConfigured", async () => {
    expect(await ctrl.status()).toEqual({ anyConfigured: true });
  });

  it("save delegates to service.upsert", async () => {
    await ctrl.save("youtube", { enabled: true, secrets: { apiKey: "k" } });
    expect(svc.upsert).toHaveBeenCalledWith("youtube", {
      enabled: true,
      secrets: { apiKey: "k" },
    });
  });

  it("test delegates to service.test", async () => {
    expect(await ctrl.test("youtube")).toEqual({ ok: true, message: "ok" });
  });
});
