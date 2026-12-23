import { tool } from "ai";
import { z } from "zod";
import { BATCH_MAX, batchIds, eachItem } from "@/lib/assistant-batch";
import { categoryIdsFor } from "@/lib/categories";
import { CATEGORY_NAME_MAX } from "@/lib/category";
import {
  AVATAR_ICON_NAMES,
  isAvatar,
  isAvatarColor,
} from "@/lib/reminder-avatar";
import {
  describeRepeat,
  type RepeatEnd,
  repeatEndSchema,
  repeatSchema,
  UNCATEGORIZED,
} from "@/lib/reminder-repeat";
import { getReminderSettings } from "@/lib/reminder-settings";
import {
  addReminder,
  editReminder,
  listReminders,
  markReminderDone,
  REMINDERS_MAX,
  REMINDERS_PAGE,
  type ReminderRow,
  reminderSchedule,
  remindersBetween,
  removeReminder,
} from "@/lib/reminders";
import type { Space } from "@/lib/space";

const REMINDERS_URL = "/app/reminders";

const id = z
  .string()
  .min(1)
  .max(100)
  .describe(
    "A reminder id from list_reminders. One time of a repeating series has its own id (series id@time).",
  );
const title = z.string().trim().min(1).max(500);
const when = z.iso
  .datetime({ offset: true })
  .describe(
    "A moment as ISO 8601 with the user's UTC offset, e.g. 2026-10-26T17:00:00+05:30. Work it out from the current time in the context.",
  );

/** Shown in the confirmation, in the same order as ids; the ids decide. */
const confirmTitles = z
  .array(z.string().max(500))
  .max(BATCH_MAX)
  .describe(
    "Their titles, in the same order as ids, shown to the user when confirming.",
  );

const avatar = z
  .string()
  .refine(
    isAvatar,
    `Use icon:<name> (${AVATAR_ICON_NAMES.join(", ")}) or one emoji.`,
  )
  .describe(
    `What the reminder shows on its left: "icon:<name>" with a name from ${AVATAR_ICON_NAMES.join(", ")}, or a single emoji like "🛒".`,
  );
const avatarColor = z
  .string()
  .refine(isAvatarColor, "Use #rrggbb.")
  .describe("The avatar's colour as #rrggbb, e.g. #22c55e.");

const repeat = repeatSchema.describe(
  'Makes it a series, like a recurring Outlook event: {kind:"interval", every, unit:"day"|"week"|"month"|"year"} ("every 2 days", "every other week", "every year"), {kind:"weekdays", days, every?} with 0 = Sunday and every = weeks apart ("every Mon and Thu", weekdays are 1-5, "every 2 weeks on Tue"), {kind:"monthdays", days, every?} with 1-31 and every = months apart ("every month on the 2nd, 5th and 12th", "every 3 months on the 15th"), or {kind:"nthweekday", nth, day, every?} with nth 1-4 or -1 for the last ("the first Monday of every month", "every 2 months on the last Friday"), or {kind:"spaced", days} for revising: the first time, then once each that many days after it ("review after 1, 4, 14 and 30 days"; it ends by itself, so no repeatEnd). Leave every out for 1. Weeks and months count from the first time. Needs a time, which is the first one; each time is then its own reminder.',
);

const repeatEnd = repeatEndSchema.describe(
  'When the series stops: {kind:"until", until} (ISO with offset, the end of that day), {kind:"count", count} times, or {kind:"never"}. New series default to six months on.',
);

const scope = z
  .enum(["this", "following", "all"])
  .describe(
    'For one time of a series, like Outlook: "this" (default) is only that time, "following" is it and every later one (the series splits there), "all" is the whole series. Repeat or end changes need "following" or "all".',
  );

const byId = (reminderId: string) => reminderId;

/**
 * Server-only: the assistant's tools for reminders, with the same
 * rules as the Reminders page. Times are read and shown in the user's zone.
 */
export function reminderTools(
  userId: string,
  space: Space,
  timeZone: string,
  hour12 = false,
) {
  const local = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    dateStyle: "full",
    timeStyle: "short",
    hourCycle: hour12 ? "h12" : "h23",
  });
  const describe = (row: ReminderRow) => ({
    id: row.id,
    title: row.title,
    due: row.dueAt ? local.format(new Date(row.dueAt)) : null,
    dueAt: row.dueAt,
    notifies: row.remind && row.dueAt !== null,
    done: row.completedAt !== null,
    ...(row.seriesId
      ? {
          seriesId: row.seriesId,
          repeats: row.repeat ? describeRepeat(row.repeat) : null,
          ends: row.repeatEnd ? endText(row.repeatEnd) : null,
          ...(row.occurrence ? { occurrence: row.occurrence } : {}),
          ...(row.progress
            ? {
                reviews: `${row.progress.done} of ${row.progress.total} done`,
              }
            : {}),
        }
      : {}),
    ...(row.avatar ? { avatar: row.avatar } : {}),
    ...(row.avatarColor ? { avatarColor: row.avatarColor } : {}),
    ...(row.notes ? { notes: row.notes } : {}),
    ...(row.categories.length
      ? { categories: row.categories.map((c) => c.name) }
      : {}),
    linked: row.note
      ? { kind: "note", id: row.note.id, title: row.note.title }
      : row.doc
        ? { kind: "doc", id: row.doc.id, title: row.doc.title }
        : null,
  });

  function endText(end: RepeatEnd) {
    if (end.kind === "never") return "never";
    if (end.kind === "count") return `after ${end.count} times`;
    return `on ${local.format(new Date(end.until))}`;
  }

  return {
    create_reminder: tool({
      description:
        "Add one or more reminders, each optionally at a time (with a notification). revise: true makes a revision, reviewed after the user's own review intervals.",
      inputSchema: z.object({
        reminders: z
          .array(
            z.object({
              title,
              notes: z.string().max(10_000).optional(),
              when: when
                .optional()
                .describe(`${when.description} Omit for no date.`),
              notify: z
                .boolean()
                .optional()
                .describe("Send a notification at that time. Default true."),
              avatar: avatar.optional(),
              avatarColor: avatarColor.optional(),
              repeat: repeat.optional(),
              repeatEnd: repeatEnd.optional(),
              revise: z
                .boolean()
                .optional()
                .describe(
                  "A revision of something just learnt: spaced reviews after the user's review intervals (set in Settings), starting at when, or now when when is left out. Don't pass repeat with it.",
                ),
              reviewSet: z
                .string()
                .trim()
                .min(1)
                .max(40)
                .optional()
                .describe(
                  "With revise: the name of one of the user's review sets (Settings › Revision) to use instead of their intervals.",
                ),
              categories: z
                .array(z.string().trim().min(1).max(CATEGORY_NAME_MAX))
                .max(10)
                .optional()
                .describe(
                  "Category names to put it in; missing ones are made. Use list_categories for the user's.",
                ),
            }),
          )
          .min(1)
          .max(BATCH_MAX),
      }),
      execute: async ({ reminders }) =>
        eachItem(
          reminders,
          (_item, index) => `item ${index + 1}`,
          async ({
            title,
            notes,
            when,
            notify,
            avatar,
            avatarColor,
            repeat: given,
            repeatEnd,
            revise,
            reviewSet,
            categories,
          }) => {
            let repeat = given;
            if (revise && !given) {
              const settings = await getReminderSettings(userId);
              const set = reviewSet
                ? settings.reviewSets.find(
                    (s) => s.name.toLowerCase() === reviewSet.toLowerCase(),
                  )
                : null;
              if (reviewSet && !set) {
                return {
                  error: `No review set named "${reviewSet}". The user's sets: ${settings.reviewSets.map((s) => s.name).join(", ") || "none"}.`,
                };
              }
              repeat = {
                kind: "spaced" as const,
                days: set?.days ?? settings.reviewDays,
              };
            }
            // A revision is of something just learnt: it starts now.
            if (revise && !when) when = new Date().toISOString();
            if (repeat && !when) {
              return { error: "A repeating reminder needs a time." };
            }
            const categoryIds = categories?.length
              ? (await categoryIdsFor(userId, categories)).ids
              : undefined;
            const created = await addReminder(userId, space, {
              title,
              notes,
              dueAt: when ? new Date(when) : null,
              remind: notify ?? true,
              avatar,
              avatarColor,
              repeat,
              repeatEnd,
              timeZone,
              categoryIds,
            });
            return {
              id: created.id,
              title,
              due: created.dueAt ? local.format(created.dueAt) : null,
              notifies: Boolean(when) && (notify ?? true),
              ...(repeat ? { repeats: describeRepeat(repeat) } : {}),
              url: REMINDERS_URL,
            };
          },
        ),
    }),

    list_reminders: tool({
      description:
        "List the user's reminders: open ones soonest first (undated last), and optionally recently completed ones. Each time of a repeating series is listed on its own with the series' seriesId, rule and end. Times are in the user's zone. more: true means there are later ones; ask for a bigger limit. For one category use list_category_items; uncategorized: true lists only reminders with no category.",
      inputSchema: z.object({
        includeCompleted: z.boolean().optional(),
        uncategorized: z.boolean().optional(),
        limit: z
          .number()
          .int()
          .min(1)
          .max(REMINDERS_MAX)
          .optional()
          .describe(`Dated ones to list, default ${REMINDERS_PAGE}.`),
      }),
      execute: async ({ includeCompleted, uncategorized, limit }) => {
        const { open, done, more, doneMore } = await listReminders(
          userId,
          space,
          {
            limit,
            doneLimit: limit,
            ...(uncategorized
              ? { category: UNCATEGORIZED, doneCategory: UNCATEGORIZED }
              : {}),
          },
        );
        return {
          open: open.map(describe),
          more,
          ...(includeCompleted
            ? { completed: done.map(describe), moreCompleted: doneMore }
            : {}),
        };
      },
    }),

    reminder_calendar: tool({
      description:
        "Every reminder and review due between two moments, open and completed, as the Reminders calendar shows them: one-offs, each time of a series (moved times at their new time) and revisions with their progress. Use it for \"what's on next week\" or a month's plan. Up to 92 days per call.",
      inputSchema: z.object({
        from: when.describe("The start, ISO with the user's UTC offset."),
        to: when.describe("The end (not included), ISO with offset."),
        uncategorized: z.boolean().optional(),
      }),
      execute: async ({ from, to, uncategorized }) => {
        const start = new Date(from);
        const end = new Date(to);
        if (end <= start) return { error: "to must be after from." };
        if (end.getTime() - start.getTime() > 92 * 86_400_000) {
          return { error: "Ask for 92 days or fewer at a time." };
        }
        const { items, more } = await remindersBetween(
          userId,
          space,
          start,
          end,
          uncategorized ? UNCATEGORIZED : undefined,
        );
        return {
          items: items.map(describe),
          more,
          url: `${REMINDERS_URL}/calendar?month=${from.slice(0, 7)}`,
        };
      },
    }),

    reminder_schedule: tool({
      description:
        "The real times of one or more reminders, as the app's Schedule shows them: upcoming (a series' next times, its last missed one first, moved times at their new time) and completed. Takes a reminder or series id; each time has its own id for complete_reminder, update_reminder or delete_reminder.",
      inputSchema: z.object({ ids: batchIds(id) }),
      execute: async ({ ids }) =>
        eachItem(ids, byId, async (reminderId) => {
          const schedule = await reminderSchedule(userId, space, reminderId);
          if (schedule === null) return { error: "No reminder with that id." };
          return {
            id: schedule.id,
            title: schedule.title,
            upcoming: schedule.upcoming.map(describe),
            completed: schedule.completed.map(describe),
            more: schedule.more,
            url: REMINDERS_URL,
          };
        }),
    }),

    update_reminder: tool({
      description:
        "Change one or more reminders: title, notes, time, notification, repeat, its end, avatar or its colour, the same change for each. For one time of a series pass scope; with all, a new time moves every time by as much. To snooze, set a later time. A new time sends the notification again.",
      inputSchema: z.object({
        ids: batchIds(id),
        title: title.optional(),
        notes: z.string().max(10_000).optional(),
        when: when
          .nullable()
          .optional()
          .describe(`${when.description} null removes the date.`),
        notify: z.boolean().optional(),
        repeat: repeat
          .nullable()
          .optional()
          .describe(`${repeat.description} null stops it repeating.`),
        repeatEnd: repeatEnd.optional(),
        scope: scope.optional(),
        avatar: avatar
          .nullable()
          .optional()
          .describe(`${avatar.description} null goes back to the default.`),
        avatarColor: avatarColor
          .nullable()
          .optional()
          .describe(`${avatarColor.description} null is neutral.`),
      }),
      execute: async ({
        ids,
        title,
        notes,
        when,
        notify,
        repeat,
        repeatEnd,
        scope,
        avatar,
        avatarColor,
      }) => {
        const dueAt =
          when === undefined ? undefined : when ? new Date(when) : null;
        return eachItem(ids, byId, async (reminderId) => {
          const updated = await editReminder(
            userId,
            reminderId,
            {
              title,
              notes,
              dueAt,
              remind: notify,
              avatar,
              avatarColor,
              repeat,
              repeatEnd,
              timeZone,
            },
            scope,
            space,
          );
          if (updated === null) return { error: "No reminder with that id." };
          return {
            id: updated.id,
            title: updated.title,
            notifies: updated.notifies,
            repeats: updated.repeat ? describeRepeat(updated.repeat) : null,
            ...(dueAt !== undefined
              ? { due: dueAt ? local.format(dueAt) : null }
              : {}),
            url: REMINDERS_URL,
          };
        });
      },
    }),

    complete_reminder: tool({
      description:
        "Check one or more reminders off as done, or back to open with done: false. For a series, pass the id of the time to check off; a series id checks off its next open time. Checking off a revision's review plans its later reviews from that day when the user has that on (a day late moves them a day).",
      inputSchema: z.object({
        ids: batchIds(id),
        done: z.boolean().optional(),
      }),
      execute: async ({ ids, done }) =>
        eachItem(ids, byId, async (reminderId) => {
          const updated = await markReminderDone(
            userId,
            reminderId,
            done ?? true,
            space,
          );
          if (updated === null) return { error: "No reminder with that id." };
          return { id: updated.id, title: updated.title, done: done ?? true };
        }),
    }),

    delete_reminder: tool({
      description:
        "Delete one or more reminders. For one time of a series pass scope (this, following or all; a series id deletes the whole series). The user is asked to confirm once for the whole batch. To finish one, use complete_reminder instead.",
      inputSchema: z.object({
        ids: batchIds(id),
        titles: confirmTitles,
        scope: scope.optional(),
      }),
      execute: async ({ ids, scope }) =>
        eachItem(ids, byId, async (reminderId) => {
          const removed = await removeReminder(
            userId,
            reminderId,
            scope ?? (reminderId.includes("@") ? "this" : "all"),
            space,
          );
          if (removed === null) return { error: "No reminder with that id." };
          return { id: reminderId, title: removed.title };
        }),
    }),
  };
}
