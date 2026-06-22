import { serializeAuditLog } from "./audit.serializer";

test("serializes an audit row to a JSON-friendly DTO", () => {
  const dto = serializeAuditLog({
    id: "aud-1",
    userId: "usr-001",
    action: "auth.login",
    detail: "ok",
    ip: "127.0.0.1",
    at: new Date("2026-06-22T10:00:00.000Z"),
  });
  expect(dto).toEqual({
    id: "aud-1",
    userId: "usr-001",
    action: "auth.login",
    detail: "ok",
    ip: "127.0.0.1",
    at: "2026-06-22T10:00:00.000Z",
  });
});

test("nullable userId and ip pass through as null", () => {
  const dto = serializeAuditLog({
    id: "aud-2",
    userId: null,
    action: "auth.login_failed",
    detail: "unknown@x.io",
    ip: null,
    at: new Date("2026-06-22T11:00:00.000Z"),
  });
  expect(dto.userId).toBeNull();
  expect(dto.ip).toBeNull();
  expect(dto.action).toBe("auth.login_failed");
});
