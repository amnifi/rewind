import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type { Repeat } from "@/lib/reminder-repeat";
import { organization, user } from "./auth";

/**
 * A to-do with an optional time, listed on Reminders. `remindAt` set means a
 * push notification at that moment; `notifiedAt` records that it went out
 * (cleared when the time changes, so it fires again). Times carry a zone:
 * they are moments, compared against the server's clock.
 *
 * With `repeat` it is a series, like a recurring event in Outlook: `dueAt` is
 * its first time and each later one is worked out from the rule, until
 * `repeatUntil`, after `repeatCount` times, or forever. Changes to one
 * occurrence live in `reminderOccurrence`. A series' `remindAt` is its next
 * alert, moved on each time one goes out.
 *
 * `organizationId` is the space it belongs to (null for Personal); like
 * notes, reminders stay private to their owner in a team space.
 */
export const reminder = pgTable(
  "reminder",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    organizationId: text("organization_id").references(() => organization.id, {
      onDelete: "cascade",
    }),
    title: text("title").notNull(),
    notes: text("notes").default("").notNull(),
    /** The Notes note it was made from, if any. A plain id, no foreign key. */
    noteId: text("note_id"),
    /** The note's title as last seen; display only, refreshed from Notes. */
    noteTitle: text("note_title"),
    /** The Notes doc it was made from, if any. A plain id, no foreign key. */
    docId: text("doc_id"),
    /** The doc's title as last seen; display only, refreshed from Notes. */
    docTitle: text("doc_title"),
    /** What the row shows on its left: `icon:<name>` or an emoji. */
    avatar: text("avatar"),
    /** The avatar's colour as `#rrggbb`, picked by the user. */
    avatarColor: text("avatar_color"),
    dueAt: timestamp("due_at", { withTimezone: true }),
    remindAt: timestamp("remind_at", { withTimezone: true }),
    notifiedAt: timestamp("notified_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    /**
     * How it comes back once checked off; checking it off then moves
     * `dueAt` to the next time instead of completing it.
     */
    repeat: jsonb("repeat").$type<Repeat>(),
    /** The IANA zone the repeat keeps its days and time of day in. */
    timeZone: text("time_zone"),
    /** A series ends after this moment; with no count either, never. */
    repeatUntil: timestamp("repeat_until", { withTimezone: true }),
    /** A series ends after this many times. */
    repeatCount: integer("repeat_count"),
    /** A series notifies at each time. */
    remind: boolean("remind").default(true).notNull(),
    position: integer("position").default(0).notNull(),
    deletedAt: timestamp("deleted_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("reminder_userId_completedAt_dueAt_idx").on(
      table.userId,
      table.completedAt,
      table.dueAt,
    ),
    index("reminder_remindAt_idx").on(table.remindAt),
    index("reminder_organizationId_idx").on(table.organizationId),
  ],
);

/**
 * One time of a repeating reminder that differs from its series: moved,
 * renamed, checked off or deleted. Keyed by the time the rule gives it
 * (`occursAt`); null fields follow the series. A moved one keeps its own
 * alert in `remindAt`.
 */
export const reminderOccurrence = pgTable(
  "reminder_occurrence",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    reminderId: text("reminder_id")
      .notNull()
      .references(() => reminder.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    occursAt: timestamp("occurs_at", { withTimezone: true }).notNull(),
    title: text("title"),
    notes: text("notes"),
    /** Moved to this time. */
    dueAt: timestamp("due_at", { withTimezone: true }),
    remind: boolean("remind"),
    remindAt: timestamp("remind_at", { withTimezone: true }),
    notifiedAt: timestamp("notified_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("reminder_occurrence_reminderId_occursAt_idx").on(
      table.reminderId,
      table.occursAt,
    ),
    index("reminder_occurrence_remindAt_idx").on(table.remindAt),
    index("reminder_occurrence_userId_completedAt_idx").on(
      table.userId,
      table.completedAt,
    ),
  ],
);

/**
 * A user's revision defaults: the review gaps a new revision gets, the
 * review sets they saved, and whether checking a review off plans the later
 * ones from that day. No row
 * means the defaults (`DEFAULT_REVIEW_DAYS`, planned from when you revise).
 */
export const reminderSettings = pgTable("reminder_settings", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  /** Days after the first time, rising; null is `DEFAULT_REVIEW_DAYS`. */
  reviewDays: jsonb("review_days").$type<number[]>(),
  reviewFromDone: boolean("review_from_done").default(true).notNull(),
  /** Named review sets; null is the app's (`REVIEW_PRESETS`). */
  reviewSets: jsonb("review_sets").$type<{ name: string; days: number[] }[]>(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
});
