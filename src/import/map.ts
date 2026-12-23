import type { userAiSettings } from "../db/schema/ai";
import type {
  account,
  invitation,
  member,
  organization,
  user,
} from "../db/schema/auth";
import type { category, itemCategory } from "../db/schema/categories";
import type {
  reminder,
  reminderOccurrence,
  reminderSettings,
} from "../db/schema/reminders";
import { FILES_PATH } from "../lib/avatars";
import { SecretboxDecryptError } from "../lib/secretbox";
import { resealSecrets } from "./reseal";

// Pure row mapping from Notes (as `pg` returns it: snake_case) to Rewind
// (drizzle camelCase insert shapes). No database, no environment.

type Row = Record<string, unknown>;

export type NotesRows = {
  users: Row[];
  accounts: Row[];
  organizations: Row[];
  members: Row[];
  invitations: Row[];
  categories: Row[];
  itemCategories: Row[];
  reminders: Row[];
  occurrences: Row[];
  reminderSettings: Row[];
  aiSettings: Row[];
  appSettings: { aiSettings: unknown; aiShared: boolean } | null;
  noteTitles: Map<string, string>;
  docTitles: Map<string, string>;
};

export type RewindRows = {
  users: (typeof user.$inferInsert)[];
  accounts: (typeof account.$inferInsert)[];
  organizations: (typeof organization.$inferInsert)[];
  members: (typeof member.$inferInsert)[];
  invitations: (typeof invitation.$inferInsert)[];
  categories: (typeof category.$inferInsert)[];
  itemCategories: (typeof itemCategory.$inferInsert)[];
  reminders: (typeof reminder.$inferInsert)[];
  occurrences: (typeof reminderOccurrence.$inferInsert)[];
  reminderSettings: (typeof reminderSettings.$inferInsert)[];
  userAiSettings: (typeof userAiSettings.$inferInsert)[];
  appSettings: { aiSettings: unknown; aiShared: boolean } | null;
};

const camel = (s: string) =>
  s.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());

/** snake_case row -> camelCase object, leaving out the `drop` columns. */
function toCamel<T>(row: Row, drop: string[] = []): T {
  const out: Row = {};
  for (const [k, v] of Object.entries(row)) {
    if (!drop.includes(k)) out[camel(k)] = v;
  }
  return out as T;
}

const time = (v: unknown) => new Date(v as string | number | Date).getTime();

/** Time zone of each user's most recently created reminder that has one. */
export function latestTimeZones(reminders: Row[]): Map<string, string> {
  const newest = new Map<string, { at: number; zone: string }>();
  for (const r of reminders) {
    const zone = r.time_zone;
    if (typeof zone !== "string" || !zone) continue;
    const userId = r.user_id as string;
    const at = time(r.created_at);
    const seen = newest.get(userId);
    if (!seen || at > seen.at) newest.set(userId, { at, zone });
  }
  return new Map([...newest].map(([id, { zone }]) => [id, zone]));
}

/** Storage key behind an avatar served through the app, else null. */
export function avatarKey(image: string | null): string | null {
  return image?.startsWith(FILES_PATH) ? image.slice(FILES_PATH.length) : null;
}

function reseal(
  value: unknown,
  keys: { notes: Buffer; rewind: Buffer },
  source: string,
): unknown {
  try {
    return resealSecrets(value, keys.notes, keys.rewind);
  } catch (e) {
    if (e instanceof SecretboxDecryptError) {
      throw new SecretboxDecryptError(
        `${source}: ${e.message} — check NOTES_SECRETS_ENCRYPTION_KEY`,
        { cause: e },
      );
    }
    throw e;
  }
}

export function mapImport(
  rows: NotesRows,
  keys: { notes: Buffer; rewind: Buffer },
): RewindRows {
  const zones = latestTimeZones(rows.reminders);
  const reminderLinks = rows.itemCategories.filter(
    (ic) => ic.reminder_id != null,
  );
  const usedCategories = new Set(reminderLinks.map((ic) => ic.category_id));
  const titleOf = (titles: Map<string, string>, id: unknown) =>
    (typeof id === "string" ? titles.get(id) : undefined) ?? null;

  return {
    users: rows.users.map((u) => ({
      ...toCamel<typeof user.$inferInsert>(u),
      timeZone: zones.get(u.id as string) ?? null,
    })),
    accounts: rows.accounts.map((a) => ({
      ...toCamel<typeof account.$inferInsert>(a),
      accessToken: null,
      refreshToken: null,
      idToken: null,
      accessTokenExpiresAt: null,
      refreshTokenExpiresAt: null,
    })),
    organizations: rows.organizations.map((o) => toCamel(o)),
    members: rows.members.map((m) => toCamel(m)),
    invitations: rows.invitations
      .filter((i) => i.status === "pending")
      .map((i) => toCamel(i)),
    categories: rows.categories
      .filter((c) => usedCategories.has(c.id))
      .map((c) => toCamel(c)),
    itemCategories: reminderLinks.map((ic) =>
      toCamel(ic, ["note_id", "doc_id"]),
    ),
    reminders: rows.reminders.map((r) => ({
      ...toCamel<typeof reminder.$inferInsert>(r),
      noteTitle: titleOf(rows.noteTitles, r.note_id),
      docTitle: titleOf(rows.docTitles, r.doc_id),
    })),
    occurrences: rows.occurrences.map((o) => toCamel(o)),
    reminderSettings: rows.reminderSettings.map((s) => toCamel(s)),
    userAiSettings: rows.aiSettings.map((s) => ({
      ...toCamel<typeof userAiSettings.$inferInsert>(s, ["edit_mode"]),
      settings: reseal(
        s.settings,
        keys,
        `user_ai_settings user ${String(s.user_id)}`,
      ),
    })),
    appSettings: rows.appSettings
      ? {
          aiSettings: reseal(rows.appSettings.aiSettings, keys, "app_settings"),
          aiShared: rows.appSettings.aiShared,
        }
      : null,
  };
}
