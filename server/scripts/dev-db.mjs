// Zero-Docker local Postgres for development.
//
// Spins up a portable Postgres (embedded-postgres) with the same credentials as
// docker-compose.yml, so the app can run against a real Postgres without Docker
// or an admin install. Keeps running until Ctrl+C.
//
//   npm run db:dev                 # default port 5432
//   PG_DEV_PORT=5433 npm run db:dev  # if 5432 is already taken
//
import EmbeddedPostgres from "embedded-postgres";
import { existsSync } from "node:fs";

const port = Number(process.env.PG_DEV_PORT ?? 5432);
const dataDir = process.env.PG_DEV_DIR ?? ".pgdata";

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "leadradar",
  password: "leadradar",
  port,
  persistent: true,
});

if (!existsSync(`${dataDir}/PG_VERSION`)) {
  console.log(`Initialising embedded Postgres cluster in ${dataDir} ...`);
  await pg.initialise();
}

await pg.start();
try {
  await pg.createDatabase("leadradar");
} catch {
  // database already exists — fine
}

console.log(
  `Embedded Postgres ready on port ${port}.\n` +
    `DATABASE_URL="postgresql://leadradar:leadradar@localhost:${port}/leadradar?schema=public"\n` +
    `Press Ctrl+C to stop.`,
);

const shutdown = async () => {
  console.log("\nStopping embedded Postgres ...");
  try {
    await pg.stop();
  } catch {
    // ignore
  }
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
setInterval(() => {}, 1 << 30); // keep the process alive
