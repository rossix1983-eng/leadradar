import { describe, expect, test, beforeEach } from "vitest";
import { getToken, setToken, clearToken } from "./token";

beforeEach(() => clearToken());

describe("token store", () => {
  test("set/get/clear round-trips", () => {
    expect(getToken()).toBeNull();
    setToken("abc");
    expect(getToken()).toBe("abc");
    clearToken();
    expect(getToken()).toBeNull();
  });
});
