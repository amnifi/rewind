import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { after, before, beforeEach, describe, test } from "node:test";
import { count, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "../db/schema";
import { SecretboxDecryptError } from "../lib/secretbox";
import { notesFixture } from "./fixture";
import type { NotesRows } from "./map";
import { ImportRefused, runImport } from "./run";

const url = process.env.IMPORT_TEST_DATABASE_URL;

describe("runImport", {
  skip: !url && "IMPORT_TEST_DATABASE_URL is not set",
}, () => {
  const keys = { notes: randomBytes(32), rewind: randomBytes(32) };
  let pool: Pool;
  let db: ReturnType<typeof drizzle<typeof schema>>;

  before(() => {
    pool = new Pool({ connectionString: url });
    db = drizzle(pool, { schema });
  });
  after(() => pool.end());

  async function reset(signupEnabled = false) {
    const { rows } = await pool.query(
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public'",
    );
    const names = rows.map((r) => `"${r.tablename}"`).join(", ");
    await pool.query(`TRUNCATE ${names} CASCADE`);
    await db
      .insert(schema.appSettings)
      .values({ id: "default", signupEnabled });
  }
  beforeEach(() => reset());

  const run = (rows: NotesRows, dryRun = false, over = keys) =>
    runImport({ source: { read: async () => rows }, db, keys: over, dryRun });

  const tables = [
    schema.user,
    schema.account,
    schema.organization,
    schema.member,
    schema.invitation,
    schema.category,
    schema.itemCategory,
    schema.reminder,
    schema.reminderOccurrence,
    schema.reminderSettings,
    schema.userAiSettings,
  ];
  async function rowCounts() {
    return Promise.all(
      tables.map(async (t) => (await db.select({ n: count() }).from(t))[0].n),
    );
  }
  const nothingWritten = async () =>
    assert.deepEqual(
      await rowCounts(),
      tables.map(() => 0),
    );

  test("imports the fixture", async () => {
    const report = await run(notesFixture(keys.notes));
    assert.equal(report.dryRun, false);
    assert.deepEqual(report.tables.user, {
      read: 2,
      inserted: 2,
      skipped: 0,
    });
    assert.deepEqual(report.tables.invitation, {
      read: 1,
      inserted: 1,
      skipped: 0,
    });
    assert.deepEqual(report.tables.reminder, {
      read: 3,
      inserted: 3,
      skipped: 0,
    });
    assert.deepEqual(report.tables.member, {
      read: 2,
      inserted: 2,
      skipped: 0,
    });
    assert.deepEqual(report.tables.app_settings, {
      read: 1,
      inserted: 1,
      skipped: 0,
    });
    assert.deepEqual(report.avatars, [{ key: "avatars/u1.png", userId: "u1" }]);

    assert.deepEqual(await rowCounts(), [2, 1, 1, 2, 1, 1, 1, 3, 1, 1, 1]);
    const [ada] = await db
      .select()
      .from(schema.user)
      .where(eq(schema.user.id, "u1"));
    assert.equal(ada.timeZone, "Asia/Kolkata");
    assert.equal(ada.createdAt.toISOString(), "2026-01-02T03:04:05.000Z");
    const [r1] = await db
      .select()
      .from(schema.reminder)
      .where(eq(schema.reminder.id, "r1"));
    assert.equal(r1.noteTitle, "A note");
    const [acct] = await db.select().from(schema.account);
    assert.equal(acct.accessToken, null);
    assert.equal(acct.password, "hash");
    const [app] = await db.select().from(schema.appSettings);
    assert.equal(app.signupEnabled, false);
    assert.equal(app.aiShared, true);
    assert.notEqual(app.aiSettings, null);
  });

  test("second run skips everything", async () => {
    await run(notesFixture(keys.notes));
    const before = await rowCounts();
    const report = await run(notesFixture(keys.notes));
    for (const [name, t] of Object.entries(report.tables)) {
      assert.equal(t.inserted, 0, name);
      assert.equal(t.skipped, t.read, name);
    }
    assert.deepEqual(await rowCounts(), before);
  });

  test("dry run writes nothing", async () => {
    const report = await run(notesFixture(keys.notes), true);
    assert.equal(report.dryRun, true);
    assert.equal(report.tables.user.inserted, 2);
    assert.equal(report.tables.invitation.inserted, 1);
    assert.equal(report.tables.reminder.inserted, 3);
    await nothingWritten();
    const [app] = await db.select().from(schema.appSettings);
    assert.equal(app.aiSettings, null);
  });

  test("refuses while signups are open", async () => {
    await reset(true);
    await assert.rejects(
      run(notesFixture(keys.notes)),
      (e) => e instanceof ImportRefused && /signup/i.test(e.message),
    );
    await nothingWritten();
  });

  test("refuses when there is no app_settings row", async () => {
    await pool.query("DELETE FROM app_settings");
    await assert.rejects(run(notesFixture(keys.notes)), ImportRefused);
    await nothingWritten();
  });

  test("refuses an email that exists under another id", async () => {
    await db.insert(schema.user).values({
      id: "seed",
      name: "Seed",
      email: "ada@example.com",
    });
    await assert.rejects(
      run(notesFixture(keys.notes)),
      (e) =>
        e instanceof ImportRefused && e.message.includes("ada@example.com"),
    );
    assert.equal((await db.select({ n: count() }).from(schema.user))[0].n, 1);
    assert.equal(
      (await db.select({ n: count() }).from(schema.reminder))[0].n,
      0,
    );
  });

  test("reports every refusal reason", async () => {
    await reset(true);
    await db
      .insert(schema.user)
      .values({ id: "seed", name: "S", email: "bob@example.com" });
    await assert.rejects(
      run(notesFixture(keys.notes)),
      (e) =>
        e instanceof ImportRefused &&
        /signup/i.test(e.message) &&
        e.message.includes("bob@example.com"),
    );
  });

  test("wrong notes key aborts", async () => {
    await assert.rejects(
      run(notesFixture(keys.notes), false, {
        ...keys,
        notes: randomBytes(32),
      }),
      SecretboxDecryptError,
    );
    await nothingWritten();
  });

  test("orphan member is skipped", async () => {
    const rows = notesFixture(keys.notes);
    rows.members.push({
      id: "m3",
      organization_id: "o1",
      user_id: "ghost",
      role: "member",
      created_at: new Date(),
    });
    const report = await run(rows);
    assert.deepEqual(report.tables.member, {
      read: 3,
      inserted: 2,
      skipped: 1,
    });
  });

  test("rows of a user that is neither inserted nor present are skipped", async () => {
    const rows = notesFixture(keys.notes);
    rows.reminders.push({
      id: "r9",
      user_id: "ghost",
      title: "Lost",
      notes: "",
      remind: true,
      position: 0,
      created_at: new Date(),
      updated_at: new Date(),
    });
    const report = await run(rows);
    assert.deepEqual(report.tables.reminder, {
      read: 4,
      inserted: 3,
      skipped: 1,
    });
  });

  test("keeps Rewind's own AI setup", async () => {
    await db
      .update(schema.appSettings)
      .set({ aiSettings: { mine: true }, aiShared: false });
    const report = await run(notesFixture(keys.notes));
    assert.deepEqual(report.tables.app_settings, {
      read: 1,
      inserted: 0,
      skipped: 1,
    });
    const [app] = await db.select().from(schema.appSettings);
    assert.deepEqual(app.aiSettings, { mine: true });
    assert.equal(app.aiShared, false);
  });

  test("keeps existing users and fills in the rest", async () => {
    await db
      .insert(schema.user)
      .values({ id: "u1", name: "Ada", email: "ada@example.com" });
    const report = await run(notesFixture(keys.notes));
    assert.deepEqual(report.tables.user, {
      read: 2,
      inserted: 1,
      skipped: 1,
    });
    assert.equal(report.tables.reminder.inserted, 3);
    assert.equal(report.tables.account.inserted, 1);
  });
});
