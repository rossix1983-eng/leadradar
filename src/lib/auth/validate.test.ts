import { describe, expect, test } from "vitest";
import {
  isValidEmail,
  validateLoginForm,
  validateRegisterForm,
} from "./validate";

describe("isValidEmail", () => {
  test("accepts valid, rejects invalid", () => {
    expect(isValidEmail("sarah@leadradar.io")).toBe(true);
    expect(isValidEmail("nope")).toBe(false);
    expect(isValidEmail("a@b")).toBe(false);
  });
});

describe("validateLoginForm", () => {
  test("requires a valid email and a password", () => {
    expect(validateLoginForm({ email: "a@b.io", password: "x" })).toBeNull();
    expect(validateLoginForm({ email: "bad", password: "x" })).toMatch(/email/i);
    expect(validateLoginForm({ email: "a@b.io", password: "" })).toMatch(
      /mot de passe/i,
    );
  });
});

describe("validateRegisterForm", () => {
  const base = {
    name: "Sarah",
    email: "a@b.io",
    password: "longenough",
    confirm: "longenough",
  };
  test("accepts a complete valid form", () => {
    expect(validateRegisterForm(base)).toBeNull();
  });
  test("rejects short passwords and mismatches", () => {
    expect(
      validateRegisterForm({ ...base, password: "short", confirm: "short" }),
    ).toMatch(/8/);
    expect(validateRegisterForm({ ...base, confirm: "different" })).toMatch(
      /correspondent/i,
    );
    expect(validateRegisterForm({ ...base, name: "" })).toMatch(/nom/i);
  });
});
