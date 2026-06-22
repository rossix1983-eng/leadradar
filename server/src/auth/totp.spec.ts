import {
  totp,
  verifyTotp,
  generateSecret,
  base32Decode,
  base32Encode,
  otpauthUri,
} from "./totp";

// RFC 6238 test seed: ASCII "12345678901234567890" in base32.
const SEED = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

test("base32 round-trips arbitrary bytes", () => {
  const bytes = Buffer.from("12345678901234567890", "ascii");
  expect(base32Decode(base32Encode(bytes)).equals(bytes)).toBe(true);
});

test("matches RFC 6238 SHA-1 test vectors (6 digits)", () => {
  // Each tuple: [unix time seconds, expected 6-digit code]
  const vectors: [number, string][] = [
    [59, "287082"],
    [1111111109, "081804"],
    [1111111111, "050471"],
    [1234567890, "005924"],
    [2000000000, "279037"],
  ];
  for (const [t, expected] of vectors) {
    expect(totp(SEED, t)).toBe(expected);
  }
});

test("verifyTotp accepts the current code and rejects a wrong one", () => {
  const now = 1234567890;
  expect(verifyTotp(SEED, "005924", now)).toBe(true);
  expect(verifyTotp(SEED, "000000", now)).toBe(false);
});

test("verifyTotp tolerates one step of clock drift", () => {
  const now = 1234567890;
  const prev = totp(SEED, now - 30);
  const next = totp(SEED, now + 30);
  expect(verifyTotp(SEED, prev, now)).toBe(true);
  expect(verifyTotp(SEED, next, now)).toBe(true);
});

test("generateSecret produces a decodable base32 secret", () => {
  const secret = generateSecret();
  expect(secret.length).toBeGreaterThanOrEqual(16);
  expect(base32Decode(secret).length).toBeGreaterThan(0);
});

test("otpauthUri embeds issuer, label and secret", () => {
  const uri = otpauthUri("ABC234", "user@leadradar.io", "LeadRadar");
  expect(uri.startsWith("otpauth://totp/")).toBe(true);
  expect(uri).toContain("secret=ABC234");
  expect(uri).toContain("issuer=LeadRadar");
});
