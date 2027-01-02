import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type { CycleAccess, FlowLevel, Mood, Symptom } from "@/lib/cycle-types";
import { user } from "./auth";

/**
 * One period of the Cycle tracker: its first day and, once it has ended, its
 * last (null while it is going on). Periods of a user never overlap.
 *
 * Cycle data is health data: rows are scoped by `userId` only, with no
 * `organizationId`, so they look the same in every space and are never shown
 * to anyone else. Days are plain calendar dates with no zone.
 */
export const cyclePeriod = pgTable(
  "cycle_period",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    startDate: date("start_date", { mode: "string" }).notNull(),
    endDate: date("end_date", { mode: "string" }),
    notes: text("notes").default("").notNull(),
    /** Last writer when it was not the owner (a share with edit access). */
    updatedBy: text("updated_by").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("cycle_period_userId_startDate_idx").on(
      table.userId,
      table.startDate,
    ),
  ],
);

/**
 * What a user logged on one day: flow, symptoms, mood and notes. A day with
 * nothing logged has no row (saving an empty log deletes it). One row per
 * user and day. Logging a day never creates a period by itself.
 */
export const cycleDayLog = pgTable(
  "cycle_day_log",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    flow: text("flow").$type<FlowLevel>(),
    symptoms: jsonb("symptoms").$type<Symptom[]>().default([]).notNull(),
    mood: text("mood").$type<Mood>(),
    notes: text("notes").default("").notNull(),
    /** Last writer when it was not the owner (a share with edit access). */
    updatedBy: text("updated_by").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("cycle_day_log_userId_date_idx").on(table.userId, table.date),
  ],
);

/**
 * A user's typical lengths, used for predictions until enough cycles are
 * logged. No row means the defaults (`CYCLE_LIMITS`).
 */
export const cycleSettings = pgTable("cycle_settings", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  cycleLength: integer("cycle_length").notNull(),
  periodLength: integer("period_length").notNull(),
  moodCheckInsEnabled: boolean("mood_check_ins_enabled")
    .default(true)
    .notNull(),
  periodCheckInsEnabled: boolean("period_check_ins_enabled")
    .default(true)
    .notNull(),
  lutealLength: integer("luteal_length").notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
});

/**
 * A person the owner shares their cycle with: `view` reads everything,
 * `edit` also adds, changes and deletes periods and day logs. Rows never
 * move; they keep the owner's `userId`. Owner and grantee differ (checked in
 * code). Not part of backups.
 */
export const cycleShare = pgTable(
  "cycle_share",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    ownerId: text("owner_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    granteeId: text("grantee_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    access: text("access").$type<CycleAccess>().notNull(),
    /** The owner wants this person pushed when a period starts or ends. */
    notify: boolean("notify").notNull().default(false),
    /** The grantee turned those pushes off for themselves. */
    muted: boolean("muted").notNull().default(false),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("cycle_share_owner_grantee_idx").on(
      table.ownerId,
      table.granteeId,
    ),
    index("cycle_share_granteeId_idx").on(table.granteeId),
  ],
);

/** One delivery cursor per owner, shared by all app server instances. */
export const cycleCheckIn = pgTable("cycle_check_in", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  day: date("day", { mode: "string" }).notNull(),
  slot: integer("slot").notNull(),
  attempts: integer("attempts").notNull().default(1),
  retryAt: timestamp("retry_at", { withTimezone: true }),
});
