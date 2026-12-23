"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { changeItemCategories } from "@/lib/categories";
import { isAvatar, isAvatarColor } from "@/lib/reminder-avatar";
import {
  repeatEndSchema,
  repeatSchema,
  reviewDaysSchema,
  reviewSetsSchema,
} from "@/lib/reminder-repeat";
import {
  getReminderSettings,
  saveReminderSettings,
} from "@/lib/reminder-settings";
import {
  addReminder,
  editReminder,
  isSnoozeTime,
  markReminderDone,
  type ReminderUndo,
  reminderSchedule,
  removeReminder,
  restoreReminder as restore,
  snoozeReminder,
} from "@/lib/reminders";
import { getCurrentUser } from "@/lib/session";
import { getActiveSpace } from "@/lib/space";

/** A reminder's id, plus `@<time>` for one time of a series. */
const idSchema = z.string().min(1).max(100);
const scopeSchema = z.enum(["this", "following", "all"]);
const categoryIdsSchema = z.array(z.string().min(1).max(100)).max(50);
const categoryChangeSchema = z.object({
  add: categoryIdsSchema.default([]),
  remove: categoryIdsSchema.default([]),
});
const avatarSchema = z.string().refine(isAvatar, "Not an icon or emoji");
const avatarColorSchema = z
  .string()
  .refine(isAvatarColor, "Not a #rrggbb colour");

/** The browser's IANA zone, which a repeat keeps its days in. */
const timeZoneSchema = z
  .string()
  .max(100)
  .refine((zone) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: zone });
      return true;
    } catch {
      return false;
    }
  }, "Unknown time zone");

const createSchema = z.object({
  title: z.string().trim().min(1).max(500),
  notes: z.string().max(10_000).default(""),
  /** A moment (ISO, with zone) picked in the browser, or none. */
  dueAt: z.iso.datetime({ offset: true }).nullable().default(null),
  /** Notify at `dueAt`. Ignored without a time. */
  remind: z.boolean().default(true),
  noteId: z.string().min(1).nullable().default(null),
  /** The note's title as the caller knows it; display only. */
  noteTitle: z.string().max(500).nullable().default(null),
  docId: z.string().min(1).nullable().default(null),
  docTitle: z.string().max(500).nullable().default(null),
  avatar: avatarSchema.nullable().default(null),
  avatarColor: avatarColorSchema.nullable().default(null),
  repeat: repeatSchema.nullable().default(null),
  /** When a repeat stops; six months on when left out. */
  repeatEnd: repeatEndSchema.nullable().default(null),
  timeZone: timeZoneSchema.optional(),
  categoryIds: categoryIdsSchema.optional(),
});

/** Adds a reminder; returns its id. */
export async function createReminder(input: z.input<typeof createSchema>) {
  const [user, space] = await Promise.all([getCurrentUser(), getActiveSpace()]);
  const { dueAt, ...rest } = createSchema.parse(input);
  const { id } = await addReminder(user.id, space, {
    ...rest,
    dueAt: dueAt ? new Date(dueAt) : null,
  });
  refresh();
  return id;
}

const updateSchema = z.object({
  id: idSchema,
  title: z.string().trim().min(1).max(500).optional(),
  notes: z.string().max(10_000).optional(),
  dueAt: z.iso.datetime({ offset: true }).nullable().optional(),
  remind: z.boolean().optional(),
  avatar: avatarSchema.nullable().optional(),
  avatarColor: avatarColorSchema.nullable().optional(),
  repeat: repeatSchema.nullable().optional(),
  repeatEnd: repeatEndSchema.optional(),
  timeZone: timeZoneSchema.optional(),
  /** For one time of a series: it, it and later ones, or the series. */
  scope: scopeSchema.default("this"),
  /** Categories to add and remove; they belong to the whole series. */
  categories: categoryChangeSchema.optional(),
});

/** Edits a reminder. A new time (or turning the alert on) arms it again. */
export async function updateReminder(input: z.input<typeof updateSchema>) {
  const user = await getCurrentUser();
  const { id, dueAt, scope, categories, ...rest } = updateSchema.parse(input);
  const updated = await editReminder(
    user.id,
    id,
    {
      ...rest,
      dueAt: dueAt === undefined ? undefined : dueAt ? new Date(dueAt) : null,
    },
    scope,
  );
  if (updated === null) return false;
  if (categories) {
    await changeItemCategories(user.id, "reminder", updated.id, categories);
  }
  refresh();
  return true;
}

/** Checks a reminder (one time of a series) off, or back on. */
export async function setReminderDone(id: string, done: boolean) {
  const user = await getCurrentUser();
  const result = await markReminderDone(user.id, idSchema.parse(id), done);
  refresh();
  return result?.id ?? null;
}

/** The times of a reminder for its Schedule; null when it's gone. */
export async function loadReminderSchedule(id: string) {
  const [user, space] = await Promise.all([getCurrentUser(), getActiveSpace()]);
  return reminderSchedule(user.id, space, idSchema.parse(id));
}

/**
 * Puts a reminder (one time of a series) off until `until`, from the snooze
 * sheet a notification opens. False when it's gone.
 */
export async function snoozeReminderUntil(id: string, until: string) {
  const user = await getCurrentUser();
  const at = new Date(z.iso.datetime({ offset: true }).parse(until));
  if (!isSnoozeTime(at)) throw new Error("Pick a time from now on.");
  const result = await snoozeReminder(user.id, idSchema.parse(id), at);
  refresh();
  return result !== null;
}

/**
 * Removes a reminder, or for one time of a series that time, it and later
 * ones, or the series. The returned undo goes to `restoreReminder`.
 */
export async function deleteReminder(
  id: string,
  scope: z.input<typeof scopeSchema> = "all",
) {
  const user = await getCurrentUser();
  const removed = await removeReminder(
    user.id,
    idSchema.parse(id),
    scopeSchema.parse(scope),
  );
  refresh();
  return removed?.undo ?? null;
}

const undoSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("row"), id: idSchema }),
  z.object({
    kind: z.literal("occurrence"),
    id: idSchema,
    occursAt: z.iso.datetime({ offset: true }),
  }),
  z.object({
    kind: z.literal("end"),
    id: idSchema,
    until: z.iso.datetime({ offset: true }).nullable(),
    count: z.number().int().min(1).nullable(),
  }),
]);

export async function restoreReminder(undo: ReminderUndo) {
  const user = await getCurrentUser();
  await restore(user.id, undoSchema.parse(undo));
  refresh();
}

/** The user's revision defaults, for New revision and the repeat picker. */
export async function loadReminderSettings() {
  const user = await getCurrentUser();
  return { userId: user.id, ...(await getReminderSettings(user.id)) };
}

const settingsSchema = z.object({
  reviewDays: reviewDaysSchema.optional(),
  reviewFromDone: z.boolean().optional(),
  reviewSets: reviewSetsSchema.optional(),
});

/** Saves the revision defaults from Settings; returns them as saved, with whose they are. */
export async function updateReminderSettings(
  input: z.input<typeof settingsSchema>,
) {
  const user = await getCurrentUser();
  return {
    userId: user.id,
    ...(await saveReminderSettings(user.id, settingsSchema.parse(input))),
  };
}
