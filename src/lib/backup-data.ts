import { and, eq, inArray, sql } from "drizzle-orm";
import { strFromU8, strToU8, zipSync } from "fflate";
import { z } from "zod";
import { db } from "@/db";
import {
  type BackupCounts,
  category,
  cycleDayLog,
  cyclePeriod,
  cycleSettings,
  itemCategory,
  member,
  reminder,
  reminderOccurrence,
} from "@/db/schema";
import { isIsoDate, periodEnd } from "@/lib/cycle-predict";
import { CYCLE_LIMITS, FLOW_LEVELS, MOODS, SYMPTOMS } from "@/lib/cycle-types";
import {
  describeRepeat,
  type Repeat,
  repeatSchema,
} from "@/lib/reminder-repeat";
import { readZipEntry, ZipTooLargeError } from "@/lib/zip";

/**
 * What a backup holds and how a restore puts it back. A backup is a .zip:
 * `backup.json` (every field a restore needs) plus the reminders as
 * `Reminders.json`, so a backup also reads without the app. Restore reads
 * only `backup.json`.
 *
 * Covered: the user's own reminders (with their changed times), including
 * what's in Trash and whether it was there, and categories. Trash is in
 * `backup.json` only, not in the readable file. Cycle data (periods, day logs
 * and settings; private health data, never tied to a space) is covered too,
 * and also readable as `Cycle.json`; backups made before it restore without. Archives made by the Notes app
 * also hold notes, docs and pins; a restore ignores those.
 */

/** Reminder columns a restore overwrites when the reminder already exists. */
export const REMINDER_RESTORE_COLUMNS = [
  "organization_id",
  "title",
  "notes",
  "note_id",
  "note_title",
  "doc_id",
  "doc_title",
  "avatar",
  "avatar_color",
  "due_at",
  "remind_at",
  "notified_at",
  "completed_at",
  "repeat",
  "time_zone",
  "repeat_until",
  "repeat_count",
  "remind",
  "position",
  "deleted_at",
] as const;

// Kept from Notes so its archives still restore; new archives use it too.
const FORMAT = "notes-backup";
const VERSION = 1;
const DATA_FILE = "backup.json";
/** Most a backup's `backup.json` may unpack to. */
const BACKUP_MAX_BYTES = 100 * 1024 * 1024;
const REMINDERS_FILE = "Reminders.json";
const CYCLE_FILE = "Cycle.json";

const iso = (date: Date | null) => date?.toISOString() ?? null;

/** Everything the user has, as it goes into `backup.json`. */
async function snapshot(userId: string) {
  const [reminders, categories, links, periods, dayLogs, [cycleConfig]] =
    await Promise.all([
      db.select().from(reminder).where(eq(reminder.userId, userId)),
      db.select().from(category).where(eq(category.userId, userId)),
      db.select().from(itemCategory).where(eq(itemCategory.userId, userId)),
      db.select().from(cyclePeriod).where(eq(cyclePeriod.userId, userId)),
      db.select().from(cycleDayLog).where(eq(cycleDayLog.userId, userId)),
      db.select().from(cycleSettings).where(eq(cycleSettings.userId, userId)),
    ]);
  const occurrences = reminders.length
    ? await db
        .select()
        .from(reminderOccurrence)
        .where(
          inArray(
            reminderOccurrence.reminderId,
            reminders.map((r) => r.id),
          ),
        )
    : [];
  const kept = new Set(reminders.map((r) => r.id));
  return {
    format: FORMAT,
    version: VERSION,
    createdAt: new Date().toISOString(),
    userId,
    reminders: reminders.map((r) => ({
      id: r.id,
      organizationId: r.organizationId,
      title: r.title,
      notes: r.notes,
      noteId: r.noteId,
      noteTitle: r.noteTitle,
      docId: r.docId,
      docTitle: r.docTitle,
      avatar: r.avatar,
      avatarColor: r.avatarColor,
      dueAt: iso(r.dueAt),
      remindAt: iso(r.remindAt),
      notifiedAt: iso(r.notifiedAt),
      completedAt: iso(r.completedAt),
      repeat: r.repeat,
      timeZone: r.timeZone,
      repeatUntil: iso(r.repeatUntil),
      repeatCount: r.repeatCount,
      remind: r.remind,
      position: r.position,
      deletedAt: iso(r.deletedAt),
      createdAt: iso(r.createdAt),
    })),
    occurrences: occurrences.map((o) => ({
      reminderId: o.reminderId,
      occursAt: iso(o.occursAt),
      title: o.title,
      notes: o.notes,
      dueAt: iso(o.dueAt),
      remind: o.remind,
      remindAt: iso(o.remindAt),
      notifiedAt: iso(o.notifiedAt),
      completedAt: iso(o.completedAt),
      deletedAt: iso(o.deletedAt),
    })),
    categories: categories.map((c) => ({
      id: c.id,
      name: c.name,
      color: c.color,
      icon: c.icon,
      position: c.position,
    })),
    itemCategories: links
      .filter((l) => kept.has(l.reminderId ?? ""))
      .map((l) => ({ categoryId: l.categoryId, reminderId: l.reminderId })),
    cyclePeriods: periods.map((p) => ({
      id: p.id,
      startDate: p.startDate,
      endDate: p.endDate,
      notes: p.notes,
    })),
    cycleDayLogs: dayLogs.map((l) => ({
      date: l.date,
      flow: l.flow,
      symptoms: l.symptoms,
      mood: l.mood,
      notes: l.notes,
    })),
    cycleSettings: cycleConfig
      ? {
          cycleLength: cycleConfig.cycleLength,
          periodLength: cycleConfig.periodLength,
          lutealLength: cycleConfig.lutealLength,
        }
      : null,
  };
}

type Snapshot = Awaited<ReturnType<typeof snapshot>>;

/**
 * The reminders in plain words for people (and other apps): repeat rules
 * spelled out, categories and linked pages by their cached title, times as
 * ISO with the offset. Changed times of a series are listed under it.
 */
function readableReminders(data: Snapshot) {
  const categoryName = new Map(data.categories.map((c) => [c.id, c.name]));
  return data.reminders
    .filter((r) => r.deletedAt === null)
    .map((r) => ({
      title: r.title,
      notes: r.notes || null,
      due: r.dueAt,
      remindAt: r.remindAt,
      completed: r.completedAt,
      repeat: r.repeat ? describeRepeat(r.repeat) : null,
      repeatUntil: r.repeatUntil,
      repeatCount: r.repeatCount,
      timeZone: r.timeZone,
      categories: data.itemCategories
        .filter((l) => l.reminderId === r.id)
        .flatMap((l) => categoryName.get(l.categoryId) ?? []),
      note: r.noteId ? r.noteTitle : null,
      doc: r.docId ? r.docTitle : null,
      changedTimes: data.occurrences
        .filter((o) => o.reminderId === r.id)
        .map((o) => ({
          occursAt: o.occursAt,
          movedTo: o.dueAt,
          title: o.title,
          completed: o.completedAt,
          deleted: o.deletedAt !== null,
        })),
    }));
}

/** The cycle data in plain words, oldest first; null when there is none. */
function readableCycle(data: Snapshot) {
  if (
    data.cyclePeriods.length === 0 &&
    data.cycleDayLogs.length === 0 &&
    !data.cycleSettings
  ) {
    return null;
  }
  return {
    settings: data.cycleSettings,
    periods: [...data.cyclePeriods]
      .sort((a, b) => a.startDate.localeCompare(b.startDate))
      .map((p) => ({
        start: p.startDate,
        end: p.endDate,
        notes: p.notes || null,
      })),
    days: [...data.cycleDayLogs]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((l) => ({
        date: l.date,
        flow: l.flow,
        symptoms: l.symptoms,
        mood: l.mood,
        notes: l.notes || null,
      })),
  };
}

/** What's out of Trash, for the counts shown in Settings. */
const live = (items: { deletedAt: string | null }[]) =>
  items.filter((item) => item.deletedAt === null).length;

export type BackupArchive = {
  name: string;
  body: Uint8Array;
  counts: BackupCounts;
};

/** The user's backup as a .zip, named for the moment it was taken (UTC). */
export async function buildBackupArchive(
  userId: string,
): Promise<BackupArchive> {
  const data = await snapshot(userId);
  const files: Record<string, Uint8Array> = {
    [DATA_FILE]: strToU8(JSON.stringify(data)),
    [REMINDERS_FILE]: strToU8(JSON.stringify(readableReminders(data), null, 2)),
  };
  const cycle = readableCycle(data);
  if (cycle) files[CYCLE_FILE] = strToU8(JSON.stringify(cycle, null, 2));
  const stamp = data.createdAt.slice(0, 16).replace("T", "-").replace(":", "");
  return {
    name: `rewind-backup-${stamp}.zip`,
    body: zipSync(files, { level: 6 }),
    counts: {
      reminders: live(data.reminders),
      categories: data.categories.length,
    },
  };
}

// What a restore accepts: the file may have been edited, so every field is
// checked before it reaches the database.
const id = z.string().min(1).max(200);
const date = z.iso.datetime({ offset: true }).nullable();
const when = (value: string | null) => (value ? new Date(value) : null);
/** In Trash since then; missing in backups made before Trash was included. */
const trashedAt = date.default(null);

/** A calendar day, "YYYY-MM-DD". */
const day = z.string().refine(isIsoDate, "Not a real day");
const cycleLength = (limit: { min: number; max: number }) =>
  z.number().int().min(limit.min).max(limit.max);

const backupSchema = z.object({
  format: z.literal(FORMAT),
  version: z.literal(VERSION),
  reminders: z.array(
    z.object({
      id,
      organizationId: id.nullable(),
      title: z.string(),
      notes: z.string(),
      noteId: id.nullable(),
      // Archives from before cached titles restore with none.
      noteTitle: z.string().nullable().default(null),
      docId: id.nullable(),
      docTitle: z.string().nullable().default(null),
      avatar: z.string().nullable(),
      avatarColor: z.string().nullable(),
      dueAt: date,
      remindAt: date,
      notifiedAt: date,
      completedAt: date,
      // The same rules the app saves a series with, so a hand-made file
      // can't store one the app can't read.
      repeat: repeatSchema.nullable(),
      timeZone: z.string().nullable(),
      repeatUntil: date,
      repeatCount: z.number().int().min(1).max(999).nullable(),
      remind: z.boolean(),
      position: z.number().int(),
      deletedAt: trashedAt,
      createdAt: date,
    }),
  ),
  occurrences: z.array(
    z.object({
      reminderId: id,
      occursAt: z.iso.datetime({ offset: true }),
      title: z.string().nullable(),
      notes: z.string().nullable(),
      dueAt: date,
      remind: z.boolean().nullable(),
      remindAt: date,
      notifiedAt: date,
      completedAt: date,
      deletedAt: date,
    }),
  ),
  categories: z.array(
    z.object({
      id,
      name: z.string().min(1).max(200),
      color: z.string().nullable(),
      // Backups from before category icons have none.
      icon: z.string().nullable().optional(),
      position: z.number().int(),
    }),
  ),
  itemCategories: z.array(
    z.object({ categoryId: id, reminderId: id.nullable() }),
  ),
  // Cycle data; backups from before the Cycle module have none of these.
  cyclePeriods: z
    .array(
      z.object({
        id,
        startDate: day,
        endDate: day.nullable(),
        notes: z.string().max(CYCLE_LIMITS.notesMax),
      }),
    )
    .optional(),
  cycleDayLogs: z
    .array(
      z.object({
        date: day,
        flow: z.enum(FLOW_LEVELS).nullable(),
        symptoms: z.array(z.enum(SYMPTOMS)),
        mood: z.enum(MOODS).nullable(),
        notes: z.string().max(CYCLE_LIMITS.notesMax),
      }),
    )
    .optional(),
  cycleSettings: z
    .object({
      cycleLength: cycleLength(CYCLE_LIMITS.cycleLength),
      periodLength: cycleLength(CYCLE_LIMITS.periodLength),
      lutealLength: cycleLength(CYCLE_LIMITS.lutealLength),
    })
    .nullable()
    .optional(),
});

export type BackupData = z.infer<typeof backupSchema>;

const DAMAGED = "The backup file is damaged or from a newer version.";

/** Reads a backup .zip; throws a readable error when it isn't one. */
export function readBackupArchive(body: Uint8Array) {
  let raw: Uint8Array | null;
  try {
    raw = readZipEntry(body, DATA_FILE, BACKUP_MAX_BYTES);
  } catch (error) {
    if (error instanceof ZipTooLargeError) {
      throw new Error("That backup is too large to restore.");
    }
    throw new Error("That file isn't a Rewind backup.");
  }
  if (!raw) throw new Error("That file isn't a Rewind backup.");
  let json: unknown;
  try {
    json = JSON.parse(strFromU8(raw));
  } catch {
    throw new Error(DAMAGED);
  }
  const parsed = backupSchema.safeParse(json);
  if (!parsed.success) throw new Error(damaged(parsed.error));
  return parsed.data;
}

/** The largest file an import reads. */
export const IMPORT_MAX_BYTES = 10 * 1024 * 1024;
/** The most periods or days a `Cycle.json` import takes. */
const IMPORT_MAX_ITEMS = 20_000;

// `Cycle.json`, the readable cycle file in a backup. Its shape is simple
// enough to write by hand, or to convert to from another app.
const cycleNotes = z
  .string()
  .max(CYCLE_LIMITS.notesMax)
  .nullable()
  .default(null);
const cycleFileSchema = z
  .object({
    settings: backupSchema.shape.cycleSettings,
    periods: z
      .array(
        z
          .object({
            start: day,
            end: day.nullable().default(null),
            notes: cycleNotes,
          })
          .refine((p) => p.end === null || p.end >= p.start, {
            message: "A period can't end before it starts",
          }),
      )
      .max(IMPORT_MAX_ITEMS)
      .optional(),
    days: z
      .array(
        z.object({
          date: day,
          flow: z.enum(FLOW_LEVELS).nullable().default(null),
          symptoms: z.array(z.enum(SYMPTOMS)).default([]),
          mood: z.enum(MOODS).nullable().default(null),
          notes: cycleNotes,
        }),
      )
      .max(IMPORT_MAX_ITEMS)
      .optional(),
  })
  .refine((c) => c.settings || c.periods || c.days, {
    message: "Expected settings, periods or days",
  });

/** What an import file holds, for the preview before it goes in. */
export type ImportPreview = {
  /** Which kind of file it was: a whole backup, or `Cycle.json`. */
  kind: "backup" | "cycle";
  reminders: number;
  categories: number;
  periods: number;
  days: number;
  cycleSettings: boolean;
};

/** "periods.3.end: …" for the first problem in a hand-made file. */
function firstIssue(error: z.ZodError) {
  const issue = error.issues[0];
  if (!issue) return "";
  const where = issue.path.join(".");
  return where ? `${where}: ${issue.message}` : issue.message;
}

/** Why a backup was refused, with the first field that's wrong. */
function damaged(error: z.ZodError) {
  return `${DAMAGED.slice(0, -1)} (${firstIssue(error)}).`;
}

/** Keeps the last of each key, so one file can't upsert a row twice. */
function lastBy<T>(items: T[], key: (item: T) => string) {
  return [...new Map(items.map((item) => [key(item), item])).values()];
}

/**
 * Reads a file picked for import: a Rewind backup .zip, its `backup.json`,
 * or its `Cycle.json`. Returns the data in backup form, with what it holds.
 */
export function readImportFile(
  bytes: Uint8Array,
): { data: BackupData; preview: ImportPreview } | { error: string } {
  if (bytes.length > IMPORT_MAX_BYTES) {
    return { error: "Files must be 10 MB or smaller." };
  }
  let data: BackupData;
  let kind: ImportPreview["kind"] = "backup";
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    try {
      data = readBackupArchive(bytes);
    } catch (error) {
      return { error: (error as Error).message };
    }
  } else {
    let json: unknown;
    try {
      json = JSON.parse(strFromU8(bytes).replace(/^\uFEFF/, ""));
    } catch {
      return { error: "That file isn't valid JSON." };
    }
    const isBackup =
      typeof json === "object" &&
      json !== null &&
      "format" in json &&
      json.format === FORMAT;
    if (isBackup) {
      const parsed = backupSchema.safeParse(json);
      if (!parsed.success) return { error: damaged(parsed.error) };
      data = parsed.data;
    } else {
      const parsed = cycleFileSchema.safeParse(json);
      if (!parsed.success) {
        return {
          error: `That file isn't a Rewind backup.json or Cycle.json (${firstIssue(parsed.error)}).`,
        };
      }
      kind = "cycle";
      const cycle = parsed.data;
      data = {
        format: FORMAT,
        version: VERSION,
        reminders: [],
        occurrences: [],
        categories: [],
        itemCategories: [],
        cycleSettings: cycle.settings ?? null,
        cyclePeriods: (cycle.periods ?? []).map((p) => ({
          id: crypto.randomUUID(),
          startDate: p.start,
          endDate: p.end,
          notes: p.notes ?? "",
        })),
        cycleDayLogs: (cycle.days ?? []).map((d) => ({
          date: d.date,
          flow: d.flow,
          symptoms: [...new Set(d.symptoms)],
          mood: d.mood,
          notes: d.notes ?? "",
        })),
      };
    }
  }
  data = {
    ...data,
    reminders: lastBy(data.reminders, (r) => r.id),
    occurrences: lastBy(
      data.occurrences,
      (o) => `${o.reminderId}|${new Date(o.occursAt).toISOString()}`,
    ),
    cyclePeriods: data.cyclePeriods && lastBy(data.cyclePeriods, (p) => p.id),
    cycleDayLogs: data.cycleDayLogs && lastBy(data.cycleDayLogs, (d) => d.date),
  };
  const preview: ImportPreview = {
    kind,
    reminders: live(data.reminders),
    categories: data.categories.length,
    periods: data.cyclePeriods?.length ?? 0,
    days: data.cycleDayLogs?.length ?? 0,
    cycleSettings: Boolean(data.cycleSettings),
  };
  const empty =
    !data.reminders.length &&
    !preview.categories &&
    !preview.periods &&
    !preview.days &&
    !preview.cycleSettings;
  if (empty) return { error: "There's nothing in that file to import." };
  return { data, preview };
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const CHUNK = 200;
function chunks<T>(rows: T[]) {
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += CHUNK)
    out.push(rows.slice(i, i + CHUNK));
  return out;
}

/**
 * Who owns each id that's already taken in `table`. An id in the backup that
 * someone else now owns can't be reused, so that item gets a new one.
 */
async function owners(
  tx: Tx,
  table: typeof reminder | typeof cyclePeriod,
  ids: string[],
) {
  const found = new Map<string, string>();
  for (const part of chunks(ids)) {
    const rows = await tx
      .select({ id: table.id, userId: table.userId })
      .from(table)
      .where(inArray(table.id, part));
    for (const row of rows) found.set(row.id, row.userId);
  }
  return found;
}

type CyclePeriodBackup = NonNullable<
  z.infer<typeof backupSchema>["cyclePeriods"]
>[number];

/**
 * The periods of a backup that can come back without overlapping one the user
 * has now (a different id) or one already chosen. Periods never overlap, so a
 * clash is skipped rather than merged. A period with no end counts as
 * `openLength` days.
 */
export function periodsToRestore(
  existing: { id: string; startDate: string; endDate: string | null }[],
  incoming: CyclePeriodBackup[],
  openLength: number,
): CyclePeriodBackup[] {
  const span = (p: { startDate: string; endDate: string | null }) => ({
    from: p.startDate,
    to: periodEnd({ id: "", notes: "", ...p }, openLength),
  });
  const kept = new Map(existing.map((p) => [p.id, span(p)]));
  const chosen: CyclePeriodBackup[] = [];
  for (const period of [...incoming].sort((a, b) =>
    a.startDate.localeCompare(b.startDate),
  )) {
    const mine = span(period);
    const clash = [...kept].some(
      ([otherId, other]) =>
        otherId !== period.id && mine.from <= other.to && other.from <= mine.to,
    );
    if (clash) continue;
    kept.set(period.id, mine);
    chosen.push(period);
  }
  return chosen;
}

function idMapFor(userId: string, ids: string[], taken: Map<string, string>) {
  return new Map(
    ids.map((old) => {
      const owner = taken.get(old);
      return [old, !owner || owner === userId ? old : crypto.randomUUID()];
    }),
  );
}

const excluded = (column: string) => sql.raw(`excluded."${column}"`);

/**
 * Puts a backup back for `userId`. Every reminder in it comes back as it was then,
 * in or out of Trash as it was; anything made since stays, and nothing is
 * deleted (a series' changed times are replaced by the backup's).
 * Reminders in a team the user has left go to Personal. One transaction: it all
 * lands, or nothing does.
 */
export async function restoreBackup(
  userId: string,
  data: z.infer<typeof backupSchema>,
  /**
   * Whose cycle the cycle data goes into: the user's own unless they import
   * into one shared with them, which the caller has checked they can edit.
   * Settings stay the owner's own then and aren't touched.
   */
  cycleOwnerId: string = userId,
): Promise<BackupCounts> {
  return db.transaction(async (tx) => {
    const memberships = await tx
      .select({ organizationId: member.organizationId })
      .from(member)
      .where(eq(member.userId, userId));
    const teams = new Set(memberships.map((m) => m.organizationId));
    const space = (orgId: string | null) =>
      orgId && teams.has(orgId) ? orgId : null;

    // Reminders. Their note and doc links are plain references to Notes.
    const reminderIds = idMapFor(
      userId,
      data.reminders.map((r) => r.id),
      await owners(
        tx,
        reminder,
        data.reminders.map((r) => r.id),
      ),
    );
    for (const part of chunks(data.reminders)) {
      await tx
        .insert(reminder)
        .values(
          part.map((r) => ({
            id: reminderIds.get(r.id) as string,
            userId,
            organizationId: space(r.organizationId),
            title: r.title,
            notes: r.notes,
            noteId: r.noteId,
            noteTitle: r.noteId ? r.noteTitle : null,
            docId: r.docId,
            docTitle: r.docId ? r.docTitle : null,
            avatar: r.avatar,
            avatarColor: r.avatarColor,
            dueAt: when(r.dueAt),
            remindAt: when(r.remindAt),
            notifiedAt: when(r.notifiedAt),
            completedAt: when(r.completedAt),
            repeat: (r.repeat ?? null) as Repeat | null,
            timeZone: r.timeZone,
            repeatUntil: when(r.repeatUntil),
            repeatCount: r.repeatCount,
            remind: r.remind,
            position: r.position,
            deletedAt: when(r.deletedAt),
            createdAt: when(r.createdAt) ?? undefined,
          })),
        )
        .onConflictDoUpdate({
          target: reminder.id,
          set: Object.fromEntries([
            ...REMINDER_RESTORE_COLUMNS.map((column) => [
              camel(column),
              excluded(column),
            ]),
            ["updatedAt", new Date()],
          ]),
          setWhere: eq(reminder.userId, userId),
        });
    }
    // A series' changed times are replaced by the backup's, so changes made
    // since (a time moved or checked off later) don't outlive the restore.
    const restoredReminders = [...reminderIds.values()];
    for (const part of chunks(restoredReminders)) {
      await tx
        .delete(reminderOccurrence)
        .where(
          and(
            inArray(reminderOccurrence.reminderId, part),
            eq(reminderOccurrence.userId, userId),
          ),
        );
    }
    const occurrences = data.occurrences.filter((o) =>
      reminderIds.has(o.reminderId),
    );
    for (const part of chunks(occurrences)) {
      await tx
        .insert(reminderOccurrence)
        .values(
          part.map((o) => ({
            reminderId: reminderIds.get(o.reminderId) as string,
            userId,
            occursAt: new Date(o.occursAt),
            title: o.title,
            notes: o.notes,
            dueAt: when(o.dueAt),
            remind: o.remind,
            remindAt: when(o.remindAt),
            notifiedAt: when(o.notifiedAt),
            completedAt: when(o.completedAt),
            deletedAt: when(o.deletedAt),
          })),
        )
        .onConflictDoUpdate({
          target: [reminderOccurrence.reminderId, reminderOccurrence.occursAt],
          set: Object.fromEntries(
            [
              "title",
              "notes",
              "due_at",
              "remind",
              "remind_at",
              "notified_at",
              "completed_at",
              "deleted_at",
            ].map((column) => [camel(column), excluded(column)]),
          ),
        });
    }

    // Categories match by name (ignoring case); missing ones come back.
    const current = await tx
      .select({ id: category.id, name: category.name })
      .from(category)
      .where(eq(category.userId, userId));
    const byName = new Map(current.map((c) => [c.name.toLowerCase(), c.id]));
    const categoryIds = new Map<string, string>();
    for (const c of data.categories) {
      let target = byName.get(c.name.toLowerCase());
      if (!target) {
        target = crypto.randomUUID();
        await tx.insert(category).values({
          id: target,
          userId,
          name: c.name,
          color: c.color,
          icon: c.icon ?? null,
          position: c.position,
        });
        byName.set(c.name.toLowerCase(), target);
      }
      categoryIds.set(c.id, target);
    }
    const links = data.itemCategories.flatMap((l) => {
      const categoryId = categoryIds.get(l.categoryId);
      const reminderId = l.reminderId ? reminderIds.get(l.reminderId) : null;
      if (!categoryId || !reminderId) return [];
      return [{ userId, categoryId, reminderId }];
    });
    for (const part of chunks(links)) {
      await tx.insert(itemCategory).values(part).onConflictDoNothing();
    }

    // Same lock as the Cycle page's period writes, so neither can add an
    // overlapping period while the other runs.
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`cycle-period:${cycleOwnerId}`}))`,
    );
    await restoreCycle(tx, cycleOwnerId, data, {
      updatedBy: cycleOwnerId === userId ? null : userId,
      settings: cycleOwnerId === userId,
    });

    return {
      reminders: live(data.reminders),
      categories: data.categories.length,
    };
  });
}

/**
 * Cycle periods, day logs and settings, upserted for `userId` only. Periods
 * that would overlap current ones are skipped; nothing is deleted.
 */
async function restoreCycle(
  tx: Tx,
  userId: string,
  data: z.infer<typeof backupSchema>,
  /** Who made the change when it isn't the owner, and whether settings apply. */
  options: { updatedBy: string | null; settings: boolean },
) {
  const { updatedBy } = options;
  if (data.cycleSettings && options.settings) {
    await tx
      .insert(cycleSettings)
      .values({ userId, ...data.cycleSettings })
      .onConflictDoUpdate({
        target: cycleSettings.userId,
        set: { ...data.cycleSettings, updatedAt: new Date() },
      });
  }

  const backedUp = data.cyclePeriods ?? [];
  if (backedUp.length) {
    const [config] = await tx
      .select()
      .from(cycleSettings)
      .where(eq(cycleSettings.userId, userId));
    const existing = await tx
      .select({
        id: cyclePeriod.id,
        startDate: cyclePeriod.startDate,
        endDate: cyclePeriod.endDate,
      })
      .from(cyclePeriod)
      .where(eq(cyclePeriod.userId, userId));
    const periodIds = idMapFor(
      userId,
      backedUp.map((p) => p.id),
      await owners(
        tx,
        cyclePeriod,
        backedUp.map((p) => p.id),
      ),
    );
    const restorable = periodsToRestore(
      existing,
      backedUp.map((p) => ({ ...p, id: periodIds.get(p.id) as string })),
      config?.periodLength ?? CYCLE_LIMITS.periodLength.default,
    );
    for (const part of chunks(restorable)) {
      await tx
        .insert(cyclePeriod)
        .values(part.map((p) => ({ ...p, userId, updatedBy })))
        .onConflictDoUpdate({
          target: cyclePeriod.id,
          set: {
            startDate: excluded("start_date"),
            endDate: excluded("end_date"),
            notes: excluded("notes"),
            updatedBy,
            updatedAt: new Date(),
          },
          setWhere: eq(cyclePeriod.userId, userId),
        });
    }
  }

  for (const part of chunks(data.cycleDayLogs ?? [])) {
    await tx
      .insert(cycleDayLog)
      .values(part.map((l) => ({ ...l, userId, updatedBy })))
      .onConflictDoUpdate({
        target: [cycleDayLog.userId, cycleDayLog.date],
        set: {
          flow: excluded("flow"),
          symptoms: excluded("symptoms"),
          mood: excluded("mood"),
          notes: excluded("notes"),
          updatedBy,
          updatedAt: new Date(),
        },
      });
  }
}

function camel(column: string) {
  return column.replace(/_(\w)/g, (_, c: string) => c.toUpperCase());
}
