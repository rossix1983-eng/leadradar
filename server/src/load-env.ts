import { existsSync, readFileSync } from "fs";
import { join } from "path";

// Loads server/.env into process.env with zero dependencies. Nothing else in
// the app reads .env at runtime (Prisma loads DATABASE_URL on its own), so
// without this SMTP_*, JWT_SECRET, REDIS_URL, etc. would silently fall back to
// their defaults. Imported FIRST in main.ts so every module sees the values.
//
// Already-set process env wins, so a shell override (e.g. the launcher passing
// a variable) still takes precedence over the file.
const file = join(process.cwd(), ".env");
try {
  if (existsSync(file)) {
    for (const raw of readFileSync(file, "utf8").split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      let val = line.slice(eq + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (key && !(key in process.env)) process.env[key] = val;
    }
  }
} catch {
  // Best-effort: fall back to whatever is already in the environment.
}
