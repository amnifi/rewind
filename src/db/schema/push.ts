import { index, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { session, user } from "./auth";

/**
 * A browser's Web Push subscription. It belongs to the session that turned
 * it on, so signing out of that device (or revoking the session) stops its
 * notifications instead of leaving them going to whoever uses it next.
 */
export const pushSubscription = pgTable(
  "push_subscription",
  {
    /** The push service URL; unique per browser profile. */
    endpoint: text("endpoint").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    sessionId: text("session_id")
      .notNull()
      .references(() => session.id, { onDelete: "cascade" }),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("push_subscription_userId_idx").on(table.userId)],
);
