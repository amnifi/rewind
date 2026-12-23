import { boolean, index, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { user } from "./auth";

/**
 * When someone last had the app open, and whether teammates may see it.
 * Admins always see it. No row means never seen and visible by default.
 */
export const userPresence = pgTable(
  "user_presence",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => user.id, { onDelete: "cascade" }),
    lastSeenAt: timestamp("last_seen_at"),
    showOnline: boolean("show_online").default(true).notNull(),
  },
  (table) => [index("user_presence_lastSeenAt_idx").on(table.lastSeenAt)],
);
