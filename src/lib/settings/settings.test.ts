import { describe, expect, test } from "vitest";
import {
  userStatusLabel,
  userStatusTone,
  maskApiKey,
  generateApiKeySecret,
} from "./settings";

describe("userStatusLabel", () => {
  test("maps status to French", () => {
    expect(userStatusLabel("active")).toBe("Actif");
    expect(userStatusLabel("invited")).toBe("Invité");
    expect(userStatusLabel("disabled")).toBe("Désactivé");
  });
});

describe("userStatusTone", () => {
  test("maps status to a tone", () => {
    expect(userStatusTone("active")).toBe("success");
    expect(userStatusTone("invited")).toBe("warning");
    expect(userStatusTone("disabled")).toBe("destructive");
  });
});

describe("maskApiKey", () => {
  test("appends a masked tail to the prefix", () => {
    expect(maskApiKey("lr_live_8f2a")).toBe("lr_live_8f2a••••••••");
  });
});

describe("generateApiKeySecret", () => {
  test("produces a unique lr_live secret", () => {
    const a = generateApiKeySecret();
    const b = generateApiKeySecret();
    expect(a.startsWith("lr_live_")).toBe(true);
    expect(a).not.toBe(b);
  });
});
