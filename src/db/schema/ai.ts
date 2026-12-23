import {
  boolean,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { user } from "./auth";

/**
 * A user's AI providers and models, as the jsonb `AiSettings` in
 * `lib/ai-settings` (read through `parseAiSettings`). Keys inside are
 * secretbox envelopes. No row means nothing is set up yet.
 */
export const userAiSettings = pgTable("user_ai_settings", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  settings: jsonb("settings").notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

/**
 * One assistant conversation: its AI SDK `UIMessage[]` as jsonb, plus the
 * chat's own toggles. Saved by the chat route after each reply; one list
 * per user, newest first.
 */
export const assistantChat = pgTable(
  "assistant_chat",
  {
    /** Chosen by the browser when the chat starts. */
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    title: text("title").default("New chat").notNull(),
    messages: jsonb("messages").notNull(),
    /** The chat's web search choice; null follows the user's setting. */
    webSearch: boolean("web_search"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("assistant_chat_userId_updatedAt_idx").on(
      table.userId,
      table.updatedAt,
    ),
  ],
);
