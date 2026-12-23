import { sql } from "drizzle-orm";
import {
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import { reminder } from "./reminders";

/**
 * A user's own label for reminders, like a category in Outlook. Private to
 * the user. Names are unique per user, ignoring case.
 */
export const category = pgTable(
  "category",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** `#rrggbb` from the same set as reminder avatars; null is neutral. */
    color: text("color"),
    /** A name from `AVATAR_ICON_NAMES`; null picks one from the name. */
    icon: text("icon"),
    position: integer("position").default(0).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("category_userId_name_idx").on(
      table.userId,
      sql`lower(${table.name})`,
    ),
  ],
);

/**
 * One reminder in one category. It cascades, so a purged reminder leaves no
 * row behind.
 * A repeating reminder is categorised as a whole series.
 */
export const itemCategory = pgTable(
  "item_category",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    categoryId: text("category_id")
      .notNull()
      .references(() => category.id, { onDelete: "cascade" }),
    reminderId: text("reminder_id").references(() => reminder.id, {
      onDelete: "cascade",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("item_category_reminder_idx").on(
      table.categoryId,
      table.reminderId,
    ),
    index("item_category_userId_idx").on(table.userId),
  ],
);
