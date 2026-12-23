import { PHASE_PRODUCTION_BUILD } from "next/constants";

/**
 * Runs once per server start. The app server is long-running (a container,
 * or `next dev`), so it also sends due reminders; a build never does.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD) return;
  const { startReminderScheduler } = await import("@/lib/reminder-scheduler");
  startReminderScheduler();
}
