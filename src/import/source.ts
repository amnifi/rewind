import { Pool, types } from "pg";
import type { NotesRows } from "./map";

/** Where Notes' rows come from; the real one reads Notes' database. */
export interface NotesSource {
  read(): Promise<NotesRows>;
}

const TIMESTAMP_WITHOUT_TIME_ZONE = 1114;

/**
 * Notes stores `timestamp without time zone` as UTC wall-clock time. Parse it
 * as UTC whatever the process time zone is. Per pool, never the global
 * `pg.types.setTypeParser`.
 */
export const utcTimestamps = {
  getTypeParser(oid: number, format?: "text" | "binary") {
    if (oid === TIMESTAMP_WITHOUT_TIME_ZONE && format !== "binary") {
      return (value: string) => new Date(`${value.replace(" ", "T")}Z`);
    }
    return types.getTypeParser(oid, format as "text");
  },
};

/** Reads Notes through `NOTES_DATABASE_URL` (a read-only role); never writes. */
export function pgNotesSource(
  url: string,
): NotesSource & { close(): Promise<void> } {
  const pool = new Pool({
    connectionString: url,
    // biome-ignore lint/suspicious/noExplicitAny: pg's types option is loosely typed
    types: utcTimestamps as any,
  });

  return {
    async read() {
      const client = await pool.connect();
      try {
        await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
        const all = async (sql: string) => (await client.query(sql)).rows;
        const titles = async (table: "note" | "doc") =>
          new Map<string, string>(
            (await all(`SELECT id, title FROM "${table}"`)).map(
              (r: { id: string; title: string }) => [r.id, r.title],
            ),
          );

        const rows: NotesRows = {
          users: await all(`SELECT * FROM "user"`),
          accounts: await all(`SELECT * FROM account`),
          organizations: await all(`SELECT * FROM organization`),
          members: await all(`SELECT * FROM member`),
          invitations: await all(
            `SELECT * FROM invitation WHERE status = 'pending'`,
          ),
          categories: await all(`SELECT * FROM category`),
          itemCategories: await all(`SELECT * FROM item_category`),
          reminders: await all(`SELECT * FROM reminder`),
          occurrences: await all(`SELECT * FROM reminder_occurrence`),
          reminderSettings: await all(`SELECT * FROM reminder_settings`),
          aiSettings: await all(`SELECT * FROM user_ai_settings`),
          appSettings: null,
          noteTitles: await titles("note"),
          docTitles: await titles("doc"),
        };
        const app = await all(
          `SELECT ai_settings, ai_shared FROM app_settings WHERE id = 'default'`,
        );
        if (app[0]) {
          rows.appSettings = {
            aiSettings: app[0].ai_settings,
            aiShared: app[0].ai_shared,
          };
        }
        await client.query("COMMIT");
        return rows;
      } catch (e) {
        await client.query("ROLLBACK").catch(() => {});
        throw e;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}
