import { tierForRole } from "./roles";

test("maps business roles to enforcement tiers", () => {
  expect(tierForRole("Admin")).toBe("admin");
  expect(tierForRole("Sales Manager")).toBe("manager");
  expect(tierForRole("RevOps Analyst")).toBe("manager");
  expect(tierForRole("SDR")).toBe("member");
});

test("unknown or empty role falls back to member", () => {
  expect(tierForRole("Intern")).toBe("member");
  expect(tierForRole("")).toBe("member");
});
