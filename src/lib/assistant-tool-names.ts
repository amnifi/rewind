/** Workspace tools the user has to confirm before they run: removals, and restoring or deleting backups. */
export const CONFIRMED_TOOLS = [
  "delete_reminder",
  "delete_categories",
  "restore_backup",
  "delete_backups",
  "delete_periods",
  // Stops sharing the user's cycle, or leaves one shared with them. Sharing is
  // granted only in the app, so no tool grants access.
  "stop_cycle_shares",
] as const;

/** Tools after which the app's lists (Reminders, categories) are out of date. */
export const WORKSPACE_WRITE_TOOLS: readonly string[] = [
  "create_reminder",
  "update_reminder",
  "complete_reminder",
  "categorize_items",
  "create_categories",
  "update_categories",
  // Adds a file to the user's Drive; no list in the app changes.
  "backup_now",
  "log_period",
  "edit_period",
  "end_period",
  "log_day",
  "update_cycle_settings",
  ...CONFIRMED_TOOLS,
];

/** The checklist the assistant keeps while it works through a request. */
export const PLAN_TOOL = "update_plan";

/** Multiple-choice questions the user answers in the panel. */
export const ASK_TOOL = "ask_user";
