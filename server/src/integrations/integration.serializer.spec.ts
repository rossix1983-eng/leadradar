import { serializeIntegration, maskHint } from "./integration.serializer";

const row = {
  id: "youtube",
  provider: "youtube",
  enabled: true,
  secretEnc: "iv:tag:ct",
  meta: JSON.stringify({ hint: "AIzaXyZ9" }),
  lastTestAt: new Date("2026-06-24T10:00:00Z"),
  lastTestOk: true,
  updatedAt: new Date("2026-06-24T11:00:00Z"),
};

describe("integration.serializer", () => {
  it("masks and never exposes the secret blob", () => {
    const dto = serializeIntegration(row);
    expect(dto).not.toHaveProperty("secretEnc");
    expect(dto.configured).toBe(true);
    expect(dto.maskedHint).toBe("••••XyZ9");
    expect(dto.meta).toEqual({ hint: "AIzaXyZ9" });
    expect(dto.lastTestAt).toBe("2026-06-24T10:00:00.000Z");
  });

  it("reports not-configured when secretEnc is empty", () => {
    const dto = serializeIntegration({ ...row, secretEnc: "", meta: "{}" });
    expect(dto.configured).toBe(false);
    expect(dto.maskedHint).toBe("");
  });

  it("maskHint returns empty for short/empty input", () => {
    expect(maskHint("")).toBe("");
    expect(maskHint("abcd")).toBe("••••abcd");
  });
});
