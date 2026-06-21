import { describe, expect, test } from "vitest";
import { validateDiscoveryInput } from "./validate";

describe("validateDiscoveryInput", () => {
  test("accepts a valid URL", () => {
    expect(validateDiscoveryInput({ url: "https://acme.io", description: "" })).toBeNull();
  });
  test("accepts a description with no URL", () => {
    expect(
      validateDiscoveryInput({ url: "", description: "Un SaaS de prospection." }),
    ).toBeNull();
  });
  test("rejects empty input", () => {
    expect(validateDiscoveryInput({ url: "", description: "" })).toMatch(/URL|description/i);
  });
  test("rejects a malformed URL", () => {
    expect(validateDiscoveryInput({ url: "not a url", description: "" })).toMatch(/URL/i);
  });
});
