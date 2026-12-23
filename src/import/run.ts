import { and, eq, inArray, isNull } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import type * as schema from "../db/schema";
import {
  account,
  appSettings,
  category,
  invitation,
  itemCategory,
  member,
  organization,
  reminder,
  reminderOccurrence,
  reminderSettings,
  user,
  userAiSettings,
} from "../db/schema";
import { avatarKey, mapImport } from "./map";
import type { NotesSource } from "./source";

type Db = NodePgDatabase<typeof schema>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export type TableReport = { read: number; inserted: number; skipped: number };
export type ImportReport = {
  tables: Record<string, TableReport>;
  avatars: { key: string; userId: string }[];
  dryRun: boolean;
};

/** The import was refused before writing anything; the message lists why. */
export class ImportRefused extends Error {
  constructor(public readonly reasons: string[]) {
    super(`Import refused: ${reasons.join("; ")}`);
    this.name = "ImportRefused";
  }
}

/** Thrown at the end of a dry run to roll the transaction back. */
class DryRunRollback extends Error {}

// Stay well under Postgres' 65535 bind parameters per statement.
const CHUNK = 500;

function chunks<T>(items: T[], size = CHUNK): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size)
    out.push(items.slice(i, i + size));
  return out;
}

/** Inserts with ON CONFLICT DO NOTHING; returns the rows really inserted. */
async function insertNew(
  tx: Tx,
  table: PgTable,
  rows: Record<string, unknown>[],
): Promise<Record<string, unknown>[]> {
  const inserted: Record<string, unknown>[] = [];
  for (const part of chunks(rows)) {
    inserted.push(
      ...(await tx
        .insert(table)
        .values(part)
        .onConflictDoNothing()
        .returning()),
    );
  }
  return inserted;
}

/** Those of `ids` that exist in the table (inserted now or already there). */
async function presentIds(
  tx: Tx,
  table: PgTable,
  idColumn: PgColumn,
  ids: string[],
): Promise<Set<string>> {
  const found = new Set<string>();
  for (const part of chunks(ids, 5000)) {
    const got = await tx
      .select({ id: idColumn })
      .from(table)
      .where(inArray(idColumn, part));
    for (const row of got) found.add(row.id as string);
  }
  return found;
}

async function checkGuards(tx: Tx, notesEmails: Map<string, string>) {
  const reasons: string[] = [];

  const [settings] = await tx
    .select({ signupEnabled: appSettings.signupEnabled })
    .from(appSettings)
    .where(eq(appSettings.id, "default"));
  if (settings?.signupEnabled ?? true) {
    reasons.push(
      "signups are open (app_settings.signup_enabled is true or missing); turn signup off first",
    );
  }

  const emails = [...notesEmails.values()];
  const clashes: string[] = [];
  for (const part of chunks(emails, 5000)) {
    const rows = await tx
      .select({ id: user.id, email: user.email })
      .from(user)
      .where(inArray(user.email, part));
    for (const row of rows) {
      const notesId = [...notesEmails].find(
        ([, email]) => email === row.email,
      )?.[0];
      if (notesId !== row.id) clashes.push(row.email);
    }
  }
  if (clashes.length) {
    reasons.push(
      `emails already in Rewind under another user id: ${clashes.join(", ")}`,
    );
  }

  if (reasons.length) throw new ImportRefused(reasons);
}

export async function runImport(opts: {
  source: NotesSource;
  db: Db;
  keys: { notes: Buffer; rewind: Buffer };
  dryRun: boolean;
}): Promise<ImportReport> {
  const rows = mapImport(await opts.source.read(), opts.keys);
  const report: ImportReport = { tables: {}, avatars: [], dryRun: opts.dryRun };

  const count = (name: string, read: number, inserted: number) => {
    report.tables[name] = { read, inserted, skipped: read - inserted };
  };

  const notesEmails = new Map(rows.users.map((u) => [u.id as string, u.email]));

  try {
    await opts.db.transaction(async (tx) => {
      await checkGuards(tx, notesEmails);

      // Insert `all` after keeping only rows that pass `keep`; rows left out
      // are skipped and counted.
      const put = async <R extends Record<string, unknown>>(
        name: string,
        table: PgTable,
        all: R[],
        keep: (row: R) => boolean = () => true,
      ) => {
        const inserted = await insertNew(tx, table, all.filter(keep));
        count(name, all.length, inserted.length);
      };

      await put("user", user, rows.users);
      const users = await presentIds(
        tx,
        user,
        user.id,
        rows.users.map((u) => u.id as string),
      );
      const ownedByUser = (r: { userId: string }) => users.has(r.userId);

      await put("account", account, rows.accounts, ownedByUser);

      await put("organization", organization, rows.organizations);
      const orgs = await presentIds(
        tx,
        organization,
        organization.id,
        rows.organizations.map((o) => o.id as string),
      );
      await put(
        "member",
        member,
        rows.members,
        (m) => users.has(m.userId) && orgs.has(m.organizationId),
      );
      await put(
        "invitation",
        invitation,
        rows.invitations,
        (i) => users.has(i.inviterId) && orgs.has(i.organizationId),
      );

      await put("category", category, rows.categories, ownedByUser);
      const categories = await presentIds(
        tx,
        category,
        category.id,
        rows.categories.map((c) => c.id as string),
      );

      await put(
        "reminder",
        reminder,
        rows.reminders,
        (r) =>
          users.has(r.userId) &&
          (r.organizationId == null || orgs.has(r.organizationId)),
      );
      const reminders = await presentIds(
        tx,
        reminder,
        reminder.id,
        rows.reminders.map((r) => r.id as string),
      );
      await put(
        "reminder_occurrence",
        reminderOccurrence,
        rows.occurrences,
        (o) => users.has(o.userId) && reminders.has(o.reminderId),
      );
      await put(
        "item_category",
        itemCategory,
        rows.itemCategories,
        (ic) =>
          users.has(ic.userId) &&
          categories.has(ic.categoryId) &&
          ic.reminderId != null &&
          reminders.has(ic.reminderId),
      );
      await put(
        "reminder_settings",
        reminderSettings,
        rows.reminderSettings,
        ownedByUser,
      );
      await put(
        "user_ai_settings",
        userAiSettings,
        rows.userAiSettings,
        ownedByUser,
      );

      // Rewind's own AI setup wins: fill it only while it is still empty.
      // signup_enabled is never touched.
      let appUpdated = 0;
      if (rows.appSettings?.aiSettings != null) {
        appUpdated = (
          await tx
            .update(appSettings)
            .set({
              aiSettings: rows.appSettings.aiSettings,
              aiShared: rows.appSettings.aiShared,
            })
            .where(
              and(
                eq(appSettings.id, "default"),
                isNull(appSettings.aiSettings),
              ),
            )
            .returning({ id: appSettings.id })
        ).length;
      }
      count("app_settings", rows.appSettings ? 1 : 0, appUpdated);

      for (const u of rows.users) {
        const key = avatarKey((u.image as string | null) ?? null);
        if (key && users.has(u.id as string)) {
          report.avatars.push({ key, userId: u.id as string });
        }
      }

      if (opts.dryRun) throw new DryRunRollback();
    });
  } catch (e) {
    if (!(e instanceof DryRunRollback)) throw e;
  }

  return report;
}
