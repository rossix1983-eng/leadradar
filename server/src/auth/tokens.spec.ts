import { signPurposeToken, verifyPurposeToken } from "./tokens";

const S = "test-secret";

test("round-trips a purpose token and returns the subject", () => {
  const t = signPurposeToken("u1", "reset", 3600, S);
  expect(verifyPurposeToken(t, "reset", S)).toBe("u1");
});

test("rejects a token used for the wrong purpose", () => {
  const t = signPurposeToken("u1", "verify", 3600, S);
  expect(verifyPurposeToken(t, "reset", S)).toBeNull();
});

test("rejects an expired token", () => {
  const t = signPurposeToken("u1", "reset", -1, S);
  expect(verifyPurposeToken(t, "reset", S)).toBeNull();
});

test("rejects a token signed with a different secret", () => {
  const t = signPurposeToken("u1", "reset", 3600, S);
  expect(verifyPurposeToken(t, "reset", "other")).toBeNull();
});
