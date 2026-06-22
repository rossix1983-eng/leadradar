import { signState, verifyState, devIdentity, providerConfig } from "./oauth";

const S = "test-secret";

test("state round-trips provider + dev identity", () => {
  const id = devIdentity("google");
  const state = signState("google", id, S);
  const parsed = verifyState(state, S);
  expect(parsed?.provider).toBe("google");
  expect(parsed?.dev?.email).toBe(id.email);
});

test("state with no dev identity parses dev as null", () => {
  const parsed = verifyState(signState("microsoft", null, S), S);
  expect(parsed?.provider).toBe("microsoft");
  expect(parsed?.dev).toBeNull();
});

test("tampered or wrong-secret state is rejected", () => {
  const state = signState("google", null, S);
  expect(verifyState(state, "other")).toBeNull();
  expect(verifyState(state + "x", S)).toBeNull();
});

test("devIdentity is deterministic per provider", () => {
  expect(devIdentity("google").email).toBe("dev.google@leadradar.io");
  expect(devIdentity("microsoft").email).toBe("dev.microsoft@leadradar.io");
});

test("providerConfig is null when no client id is configured", () => {
  delete process.env.OAUTH_GOOGLE_CLIENT_ID;
  expect(providerConfig("google")).toBeNull();
});
