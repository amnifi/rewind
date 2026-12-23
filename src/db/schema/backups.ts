import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { user } from "./auth";

/** How often a scheduled backup runs; `off` means only when asked. */
export const backupFrequencies = [
  "off",
  "hourly",
  "every_4_hours",
  "every_12_hours",
  "daily",
  "weekly",
] as const;
export type BackupFrequency = (typeof backupFrequencies)[number];

/**
 * One user's Google Drive backups: the Google account they connected (its
 * refresh token sealed with `SECRETS_ENCRYPTION_KEY`), the folder backups go
 * to, the schedule and how many backups to keep. No row means never set up.
 */
export const backupSettings = pgTable("backup_settings", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  /** The connected Google account's address, shown in Settings. */
  googleEmail: text("google_email"),
  /** Sealed; null once disconnected or after Google revoked access. */
  refreshToken: text("refresh_token"),
  /** The "Rewind backups" folder in their Drive, created on first backup. */
  folderId: text("folder_id"),
  frequency: text("frequency", { enum: backupFrequencies })
    .default("off")
    .notNull(),
  /** Older backups past this many are deleted from Drive after each run. */
  keep: integer("keep").default(14).notNull(),
  connectedAt: timestamp("connected_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const backupRunKinds = ["backup", "restore"] as const;
export const backupRunTriggers = [
  "manual",
  "scheduled",
  "pre_restore",
] as const;
export const backupRunStatuses = [
  "queued",
  "running",
  "done",
  "failed",
] as const;
export type BackupRunStatus = (typeof backupRunStatuses)[number];

/** What a backup held or a restore brought back. */
export type BackupCounts = {
  reminders: number;
  categories: number;
};

/**
 * One backup or restore, from queued to done or failed: the user's history in
 * Settings and the admin's overview. The BullMQ job id is the row's id.
 */
export const backupRun = pgTable(
  "backup_run",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: backupRunKinds }).notNull(),
    trigger: text("trigger", { enum: backupRunTriggers }).notNull(),
    status: text("status", { enum: backupRunStatuses })
      .default("queued")
      .notNull(),
    /** The Drive file written (backup) or read (restore). */
    fileId: text("file_id"),
    fileName: text("file_name"),
    size: integer("size"),
    counts: jsonb("counts").$type<BackupCounts>(),
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (table) => [
    index("backup_run_userId_createdAt_idx").on(table.userId, table.createdAt),
    index("backup_run_createdAt_idx").on(table.createdAt),
  ],
);
