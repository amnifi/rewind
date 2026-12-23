// One-time import of Notes data into Rewind. Run from the rewind-web
// container: ./node_modules/.bin/tsx scripts/import-from-notes.ts [--dry-run|--apply]
// Secrets are read from env and never printed.
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "../src/db/schema";
import { copyAvatars, s3ObjectStore } from "../src/import/avatars";
import { describeError } from "../src/import/cli-errors";
import { ImportRefused, runImport } from "../src/import/run";
import { pgNotesSource } from "../src/import/source";
import { parseMasterKey } from "../src/lib/secretbox";

function need(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

const USAGE = "usage: import-from-notes.ts [--dry-run|--apply]";

class UsageError extends Error {}

async function main() {
  const args = process.argv.slice(2);
  const unknown = args.filter((a) => a !== "--dry-run" && a !== "--apply");
  if (unknown.length) {
    throw new UsageError(`unknown argument: ${unknown.join(" ")}\n${USAGE}`);
  }
  const apply = args.includes("--apply");
  if (apply && args.includes("--dry-run")) {
    throw new Error("pass either --dry-run or --apply, not both");
  }
  const dryRun = !apply;

  const keys = {
    notes: parseMasterKey(need("NOTES_SECRETS_ENCRYPTION_KEY")),
    rewind: parseMasterKey(need("SECRETS_ENCRYPTION_KEY")),
  };
  // Build both stores up front so a missing S3 variable fails before any write.
  const rewindStore = s3ObjectStore({
    bucket: need("STORAGE_S3_BUCKET"),
    region: process.env.STORAGE_S3_REGION,
    endpoint: process.env.STORAGE_S3_ENDPOINT,
    accessKeyId: need("STORAGE_S3_ACCESS_KEY_ID"),
    secretAccessKey: need("STORAGE_S3_SECRET_ACCESS_KEY"),
  });
  const notesStore = s3ObjectStore({
    bucket: need("NOTES_STORAGE_S3_BUCKET"),
    region:
      process.env.NOTES_STORAGE_S3_REGION ?? process.env.STORAGE_S3_REGION,
    endpoint:
      process.env.NOTES_STORAGE_S3_ENDPOINT ?? process.env.STORAGE_S3_ENDPOINT,
    accessKeyId: need("NOTES_STORAGE_S3_ACCESS_KEY_ID"),
    secretAccessKey: need("NOTES_STORAGE_S3_SECRET_ACCESS_KEY"),
  });
  const source = pgNotesSource(need("NOTES_DATABASE_URL"));
  const pool = new Pool({ connectionString: need("DATABASE_URL") });
  const db = drizzle(pool, { schema });

  try {
    console.log(dryRun ? "Dry run: nothing is kept." : "Applying import.");
    const report = await runImport({ source, db, keys, dryRun });

    let copied = 0;
    let missing: { key: string; userId: string }[] = [];
    let probe: string | null = null;
    if (report.avatars.length) {
      if (dryRun) {
        // Prove the Notes credentials work; nothing is copied on a dry run.
        const first = report.avatars[0].key;
        const found = await notesStore.get(first);
        probe = `avatar read check: ${first} ${found ? "found" : "missing"} in Notes bucket`;
      } else {
        const result = await copyAvatars(
          report.avatars,
          notesStore,
          rewindStore,
        );
        copied = result.copied.length;
        missing = result.missing;
        for (const m of missing) {
          await db
            .update(schema.user)
            .set({ image: null })
            .where(eq(schema.user.id, m.userId));
        }
      }
    }

    const rows = Object.entries(report.tables);
    const width = Math.max(5, ...rows.map(([name]) => name.length));
    const line = (a: string, b: string, c: string, d: string) =>
      `${a.padEnd(width)}  ${b.padStart(6)}  ${c.padStart(8)}  ${d.padStart(7)}`;
    console.log(line("table", "read", "inserted", "skipped"));
    for (const [name, t] of rows) {
      console.log(
        line(name, String(t.read), String(t.inserted), String(t.skipped)),
      );
    }
    const skippedTables = rows.filter(
      ([name, t]) => name !== "app_settings" && t.skipped > 0,
    );
    if (skippedTables.length) {
      const total = skippedTables.reduce((n, [, t]) => n + t.skipped, 0);
      console.log(
        `WARNING: ${total} rows skipped — on a first import every table should show skipped 0; stop and investigate unless this is a re-run.`,
      );
    }
    console.log(
      dryRun
        ? `avatars: ${report.avatars.length} to copy on --apply`
        : `avatars: ${report.avatars.length} listed, ${copied} copied, ${missing.length} missing`,
    );
    if (probe) console.log(probe);
    for (const m of missing) {
      console.log(
        `  missing avatar ${m.key} (user ${m.userId}); image set to null`,
      );
    }
  } finally {
    await source.close();
    await pool.end();
  }
}

main().catch((error) => {
  if (error instanceof ImportRefused) {
    console.error("Import refused:");
    for (const reason of error.reasons) console.error(`  - ${reason}`);
    process.exit(2);
  }
  console.error(describeError(error));
  process.exit(1);
});
