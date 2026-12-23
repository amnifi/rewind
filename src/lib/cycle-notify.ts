import { format, parseISO } from "date-fns";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { user } from "@/db/schema";
import { addDays } from "@/lib/cycle-predict";
import {
  cycleNotifyRecipients,
  mergeNotifyRecipients,
} from "@/lib/cycle-shares";
import type { IsoDate } from "@/lib/cycle-types";
import { type PushMessage, queuePush } from "@/lib/push";

/**
 * Pushes about a period starting or ending, for the people a cycle is shared
 * with (and the owner, when someone else logged it). Fired by `cycles.ts`
 * after a successful write; the pure parts are exported for tests.
 */

export { mergeNotifyRecipients };

export type CycleNotifyEvent = "started" | "ended" | "logged";

/** How many days back (today included as day 0) still count as news. */
export const NOTIFY_WINDOW_DAYS = 3;

/** Whether `date` is today or up to 3 days before it. Back-filling is silent. */
export function withinNotifyWindow(date: IsoDate, today: IsoDate): boolean {
  return date <= today && date >= addDays(today, -NOTIFY_WINDOW_DAYS);
}

// parseISO reads a bare "YYYY-MM-DD" as local midnight and format prints it
// in local time too, so the day never drifts with the server's zone.
const day = (date: IsoDate, pattern: string) => format(parseISO(date), pattern);

/** "Mon 14 Dec", or "Mon 14 – Fri 18 Dec" (months/years shown where they differ). */
export function formatCycleDays(start: IsoDate, end?: IsoDate | null): string {
  if (!end || end === start) return day(start, "EEE d MMM");
  if (start.slice(0, 4) !== end.slice(0, 4)) {
    return `${day(start, "EEE d MMM yyyy")} – ${day(end, "EEE d MMM yyyy")}`;
  }
  if (start.slice(0, 7) !== end.slice(0, 7)) {
    return `${day(start, "EEE d MMM")} – ${day(end, "EEE d MMM")}`;
  }
  return `${day(start, "EEE d")} – ${day(end, "EEE d MMM")}`;
}

export type CycleNoticeInput = {
  event: CycleNotifyEvent;
  ownerId: string;
  ownerName: string;
  /** The actor's name when they are not the owner, otherwise null. */
  actorName: string | null;
  /** Whether this message is for the owner (told about someone else's write). */
  forOwner: boolean;
  periodId: string;
  startDate: IsoDate;
  endDate: IsoDate | null;
};

/** The push for one recipient. */
export function buildCycleMessage(input: CycleNoticeInput): PushMessage {
  const { event, ownerName, actorName, forOwner } = input;
  let title: string;
  if (forOwner) {
    title =
      event === "started"
        ? "Your period start was logged"
        : event === "ended"
          ? "Your period end was logged"
          : "A period was logged for you";
  } else {
    title =
      event === "started"
        ? `${ownerName}'s period started`
        : event === "ended"
          ? `${ownerName}'s period ended`
          : `${ownerName} logged a period`;
  }
  const days =
    event === "started"
      ? formatCycleDays(input.startDate)
      : event === "ended"
        ? formatCycleDays(input.endDate ?? input.startDate)
        : formatCycleDays(input.startDate, input.endDate);
  return {
    title,
    body: actorName ? `${days} · by ${actorName}` : days,
    url: forOwner ? "/app/cycle" : `/app/cycle?owner=${input.ownerId}`,
    tag: `cycle-${input.periodId}`,
  };
}

export type CycleNotifyRequest = {
  event: CycleNotifyEvent;
  ownerId: string;
  actorId: string;
  period: { id: string; startDate: IsoDate; endDate: IsoDate | null };
  /** The owner's today, so this file doesn't depend on `cycles.ts`. */
  today: IsoDate;
};

/** Who gets which push for this event; empty when it is outside the window. */
export async function planCycleNotifications(
  req: CycleNotifyRequest,
): Promise<{ userId: string; message: PushMessage }[]> {
  const { event, ownerId, actorId, period, today } = req;
  const relevant = event === "ended" ? period.endDate : period.startDate;
  if (!relevant || !withinNotifyWindow(relevant, today)) return [];
  const recipients = await cycleNotifyRecipients(ownerId, actorId);
  if (recipients.length === 0) return [];

  const ids = actorId === ownerId ? [ownerId] : [ownerId, actorId];
  const names = new Map<string, string>();
  for (const id of ids) {
    const [row] = await db
      .select({ name: user.name })
      .from(user)
      .where(eq(user.id, id))
      .limit(1);
    if (row) names.set(id, row.name);
  }
  const ownerName = names.get(ownerId) ?? "Someone";
  const actorName =
    actorId === ownerId ? null : (names.get(actorId) ?? "Someone");
  return recipients.map((userId) => ({
    userId,
    message: buildCycleMessage({
      event,
      ownerId,
      ownerName,
      actorName,
      forOwner: userId === ownerId,
      periodId: period.id,
      startDate: period.startDate,
      endDate: period.endDate,
    }),
  }));
}

/**
 * Plans and sends. Never throws and never waits on the network: `queuePush`
 * is fire and forget. Callers may leave the returned promise unawaited.
 */
export async function notifyCycleEvent(req: CycleNotifyRequest): Promise<void> {
  try {
    for (const { userId, message } of await planCycleNotifications(req)) {
      queuePush(userId, message);
    }
  } catch (error) {
    console.error("[cycle-notify] could not notify", error);
  }
}
