import { hashPassword, verifyPassword, signJwt, verifyJwt } from "./crypto.util";

test("password hash round-trips and rejects wrong password", () => {
  const stored = hashPassword("demo1234");
  expect(verifyPassword("demo1234", stored)).toBe(true);
  expect(verifyPassword("nope", stored)).toBe(false);
});

test("jwt signs and verifies, rejects tampering and bad secret", () => {
  const token = signJwt({ sub: "u1", email: "a@b.io" }, "secret", 3600);
  const payload = verifyJwt(token, "secret");
  expect(payload?.sub).toBe("u1");
  expect(verifyJwt(token, "wrong")).toBeNull();
  expect(verifyJwt(token + "x", "secret")).toBeNull();
});

test("jwt rejects an expired token", () => {
  const token = signJwt({ sub: "u1" }, "secret", -1);
  expect(verifyJwt(token, "secret")).toBeNull();
});
