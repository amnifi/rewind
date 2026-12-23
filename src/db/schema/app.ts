import { boolean, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

/**
 * Instance-wide settings an admin changes from the admin page. A single row
 * keyed `default`; no row means every setting is at its default.
 */
export const appSettings = pgTable("app_settings", {
  id: text("id").primaryKey().default("default"),
  signupEnabled: boolean("signup_enabled").default(true).notNull(),
  /**
   * The server's own AI setup, the same jsonb `AiSettings` a user keeps in
   * `user_ai_settings` (keys sealed). Null until an admin saves one.
   */
  aiSettings: jsonb("ai_settings"),
  /** Whether people without their own AI setup may use `aiSettings`. */
  aiShared: boolean("ai_shared").default(false).notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});
