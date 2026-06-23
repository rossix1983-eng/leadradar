import { generateApiKeySecret, apiKeyPrefix } from "./apikey";

describe("api key generation", () => {
  it("produces an lr_live_ prefixed secret", () => {
    expect(generateApiKeySecret()).toMatch(/^lr_live_[a-z0-9]+$/);
  });

  it("secrets are unique across calls", () => {
    const a = generateApiKeySecret();
    const b = generateApiKeySecret();
    expect(a).not.toBe(b);
  });

  it("prefix is the first 12 characters of the secret", () => {
    const secret = "lr_live_abcdefghij";
    expect(apiKeyPrefix(secret)).toBe("lr_live_abcd");
    expect(apiKeyPrefix(secret)).toHaveLength(12);
  });
});
