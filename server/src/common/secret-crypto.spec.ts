// server/src/common/secret-crypto.spec.ts
import { encryptSecret, decryptSecret } from "./secret-crypto";

describe("secret-crypto", () => {
  it("round-trips a secret", () => {
    const plain = JSON.stringify({ apiKey: "sk-test-123", clientId: "abc" });
    const enc = encryptSecret(plain);
    expect(enc).not.toContain("sk-test-123");
    expect(enc.split(":")).toHaveLength(3);
    expect(decryptSecret(enc)).toBe(plain);
  });

  it("rejects a tampered ciphertext", () => {
    const enc = encryptSecret("hello");
    const [iv, tag, ct] = enc.split(":");
    const tampered = `${iv}:${tag}:${Buffer.from("evil").toString("base64url")}`;
    expect(() => decryptSecret(tampered)).toThrow();
    void ct;
  });

  it("produces a different ciphertext each call (random IV)", () => {
    expect(encryptSecret("x")).not.toBe(encryptSecret("x"));
  });
});
