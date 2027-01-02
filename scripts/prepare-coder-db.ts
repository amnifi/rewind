import { loadEnvConfig } from "@next/env";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client } from "pg";

// Use the same environment precedence as next dev.
loadEnvConfig(process.cwd(), true);

async function prepare() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is missing.");
  const { hostname } = new URL(connectionString);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
  const client = new Client({ connectionString });
  await client.connect();
  try {
    if (local && process.env.NODE_ENV !== "production") {
      // Serialize concurrent starts until this connection closes. Existing
      // databases may need destructive migrations, so never upgrade them here.
      await client.query(
        "select pg_advisory_lock(hashtext('rewind:dev:init'))",
      );
      const { rowCount } = await client.query(
        "select 1 from pg_tables where schemaname not in ('pg_catalog', 'information_schema') limit 1",
      );
      if (rowCount === 0) {
        console.log("dev:coder: initializing the empty local database");
        await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
      }
    }
    await client.query("select signup_enabled from app_settings limit 0");
  } finally {
    await client.end();
  }
}

prepare().catch((error) => {
  console.error("dev:coder: database setup failed.", error.message);
  console.error("Check DATABASE_URL and pending migrations (pnpm db:migrate).");
  process.exitCode = 1;
});
