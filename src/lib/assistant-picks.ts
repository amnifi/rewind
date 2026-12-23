import { z } from "zod";

/**
 * What the user can add to a message from the composer: tools with `#`, and
 * with `@` the time now or agent mode. Both ride on the user message's
 * metadata, so a saved chat still shows them and the server can act on them.
 * Shared by the panel and the chat route.
 */

/** Tool sets the user can pick with `#`; `tools` are the assistant's names. */
export const TOOL_PICKS = [
  {
    id: "reminders",
    label: "Revise",
    description: "Add, change and check off revisions",
    tools: [
      "create_reminder",
      "list_reminders",
      "reminder_schedule",
      "reminder_calendar",
      "update_reminder",
      "complete_reminder",
      "delete_reminder",
    ],
  },
  {
    id: "categories",
    label: "Categories",
    description: "Sort revisions into categories",
    tools: [
      "list_categories",
      "list_category_items",
      "item_categories",
      "categorize_items",
      "create_categories",
      "update_categories",
      "delete_categories",
    ],
  },
  {
    id: "backup",
    label: "Backup",
    description: "Check, take, restore or delete Google Drive backups",
    tools: ["backup_status", "backup_now", "restore_backup", "delete_backups"],
  },
  {
    id: "cycle",
    label: "Cycle",
    description:
      "Log periods and days, check predictions, insights, settings and sharing",
    tools: [
      "get_cycle_overview",
      "get_cycle_calendar",
      "get_cycle_insights",
      "list_periods",
      "log_period",
      "edit_period",
      "end_period",
      "delete_periods",
      "get_day_logs",
      "log_day",
      "update_cycle_settings",
      "list_cycle_shares",
      "stop_cycle_shares",
    ],
  },
  {
    id: "web",
    label: "Web search",
    description: "Search the web and read pages",
    tools: ["web_search", "read_page"],
  },
] as const;

export type ToolPick = (typeof TOOL_PICKS)[number];

/**
 * Agent mode for one message, as it is written in it: every tool is on and
 * the assistant gets more steps to see a task through on its own.
 */
export const AGENT_TOKEN = "@agent";
export type ToolPickId = ToolPick["id"];

const TOOL_PICK_IDS = TOOL_PICKS.map((pick) => pick.id) as [
  ToolPickId,
  ...ToolPickId[],
];

export const messageMetadataSchema = z
  .object({
    tools: z.array(z.enum(TOOL_PICK_IDS)).max(TOOL_PICKS.length).optional(),
    /** Sent with `@agent` in it. */
    agent: z.boolean().optional(),
  })
  .optional();

export type MessageMetadata = NonNullable<
  z.infer<typeof messageMetadataSchema>
>;

/** A message's metadata, or nothing when it isn't ours. */
export function readMetadata(metadata: unknown): MessageMetadata {
  const parsed = messageMetadataSchema.safeParse(metadata);
  return (parsed.success && parsed.data) || {};
}

/** A tool pick as it is written in a message. */
export const toolToken = (id: ToolPickId) => `#${id}`;

const escapeRegExp = (text: string) =>
  text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A pattern for the token as its own word in a message. */
export function tokenPattern(token: string, flags = "") {
  return new RegExp(`(^|\\s)${escapeRegExp(token)}(?=$|[\\s.,;:!?)])`, flags);
}

/** Whether the message still has the token as its own word. */
export function hasToken(text: string, token: string) {
  return tokenPattern(token).test(text);
}

/** The text split into plain runs and the tokens it names, for highlighting. */
export function splitTokens(text: string, tokens: readonly string[]) {
  const parts: { text: string; token: boolean }[] = [];
  if (tokens.length === 0) return [{ text, token: false }];
  const sorted = [...tokens].sort((a, b) => b.length - a.length);
  const pattern = new RegExp(
    `(^|\\s)(${sorted.map(escapeRegExp).join("|")})(?=$|[\\s.,;:!?)])`,
    "g",
  );
  let at = 0;
  for (const match of text.matchAll(pattern)) {
    const start = (match.index ?? 0) + match[1].length;
    if (start > at) parts.push({ text: text.slice(at, start), token: false });
    parts.push({ text: match[2], token: true });
    at = start + match[2].length;
  }
  if (at < text.length) parts.push({ text: text.slice(at), token: false });
  return parts;
}
