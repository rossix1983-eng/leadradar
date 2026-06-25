import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LocalStorage } from "./local-storage";
import { sanitizeKey } from "./object-storage";

test("put then get round-trips the bytes", async () => {
  const dir = mkdtempSync(join(tmpdir(), "lr-store-"));
  try {
    const storage = new LocalStorage(dir, "/files");
    const { url, key } = await storage.put("report.csv", "a,b\n1,2", "text/csv");
    expect(url).toBe("/files/report.csv");
    expect(key).toBe("report.csv");
    expect((await storage.get("report.csv")).toString()).toBe("a,b\n1,2");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("keys are sanitised to prevent path traversal", async () => {
  expect(sanitizeKey("../../etc/passwd")).toBe("____etc_passwd");
  const dir = mkdtempSync(join(tmpdir(), "lr-store-"));
  try {
    const storage = new LocalStorage(dir, "/files");
    const { key } = await storage.put("../../escape.csv", "x", "text/csv");
    expect(key).not.toContain("/");
    expect(key).not.toContain("..");
    expect((await storage.get("../../escape.csv")).toString()).toBe("x");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
