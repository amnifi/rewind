import { inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { reminder, reminderOccurrence } from "@/db/schema";
import { sendCycleCheckIns } from "@/lib/cycle-check-in";
import { sendPush, vapidPublicKey } from "@/lib/push";
import { armSeries, occurrenceRef } from "@/lib/reminders";

/** How often due reminders are looked for. */
const TICK_MS = 60_000;
/** Reminders sent per tick; the rest go on the next one. */
const BATCH = 100;
/** A reminder this late (server was down) still goes out, older ones don't. */
const STALE_AFTER = "1 day";

type Due = {
  id: string;
  user_id: string;
  title: string;
  remind_at: string | Date;
  /** Set for a series: its alert moves on to the next time once sent. */
  series: boolean;
  /** Set for a moved time of a series (a `reminder_occurrence` row). */
  reminder_id?: string;
  occurs_at?: string | Date;
};

/** The id the notification's Done and Snooze buttons send back. */
function refOf(row: Due) {
  if (row.reminder_id && row.occurs_at) {
    return occurrenceRef(row.reminder_id, new Date(row.occurs_at));
  }
  return row.series ? occurrenceRef(row.id, new Date(row.remind_at)) : row.id;
}

/**
 * A tap opens the snooze sheet on Reminders: other times, Done, and the note
 * or doc it was made from.
 */
function urlOf(ref: string) {
  return `/app/reminders?snooze=${encodeURIComponent(ref)}`;
}

/**
 * Marks due reminders as sent and returns them. The claim and the mark are
 * one statement, and `SKIP LOCKED` keeps two app instances from claiming the
 * same row, so each reminder goes out once.
 */
async function claimDue(now: Date) {
  const result = await db.execute<Due>(sql`
    update reminder set notified_at = ${now}
    where id in (
      select id from reminder
      where remind_at <= ${now}
        and remind_at > ${now}::timestamptz - ${STALE_AFTER}::interval
        and notified_at is null
        and completed_at is null
        and deleted_at is null
      order by remind_at
      limit ${BATCH}
      for update skip locked
    )
    returning id, user_id, title, remind_at, repeat is not null as series
  `);
  return result.rows;
}

/** The same for times of a series moved on their own. */
async function claimMoved(now: Date) {
  const result = await db.execute<Due>(sql`
    update reminder_occurrence o set notified_at = ${now}
    from reminder r
    where r.id = o.reminder_id
      and o.id in (
        select o2.id from reminder_occurrence o2
        join reminder r2 on r2.id = o2.reminder_id
        where o2.remind_at <= ${now}
          and o2.remind_at > ${now}::timestamptz - ${STALE_AFTER}::interval
          and o2.notified_at is null
          and o2.completed_at is null
          and o2.deleted_at is null
          and r2.deleted_at is null
          -- Past the series' end ("delete this and following"), it's gone.
          and (r2.repeat_until is null or o2.occurs_at <= r2.repeat_until)
        order by o2.remind_at
        limit ${BATCH}
        for update of o2 skip locked
      )
    returning o.id, o.user_id, coalesce(o.title, r.title) as title,
      o.remind_at, false as series, o.reminder_id, o.occurs_at
  `);
  return result.rows;
}

/**
 * A series whose alert went stale (the server was down for over a day) is
 * never claimed, so it would stop for good: move each on to its next time
 * from now instead. Those missed times don't notify late.
 */
async function advanceStale(now: Date) {
  const result = await db.execute<{ id: string }>(sql`
    select id from reminder
    where repeat is not null
      and remind_at <= ${now}::timestamptz - ${STALE_AFTER}::interval
      -- Claimed but never moved on (a failure mid-tick) counts too.
      and completed_at is null
      and deleted_at is null
    order by remind_at
    limit ${BATCH}
  `);
  for (const row of result.rows) await armSeries(row.id, now);
}

async function tick() {
  // Without push keys nothing can be sent; leave reminders armed.
  if (!vapidPublicKey()) return;
  const now = new Date();
  await advanceStale(now);
  const [due, moved] = await Promise.all([claimDue(now), claimMoved(now)]);
  const missed: string[] = [];
  const missedMoved: string[] = [];
  await Promise.all(
    [...due, ...moved].map(async (row) => {
      const ref = refOf(row);
      const delivered = await sendPush(row.user_id, {
        title: row.title,
        body: "Reminder",
        url: urlOf(ref),
        tag: `reminder-${ref}`,
        reminderId: ref,
      }).catch(() => 0);
      // A series goes on to its next time either way.
      if (row.series) await armSeries(row.id, new Date(row.remind_at));
      else if (delivered === 0) {
        (row.reminder_id ? missedMoved : missed).push(row.id);
      }
    }),
  );
  // No device took it (none subscribed yet, or a failure): arm it again so a
  // device turned on later still hears about it, until it goes stale.
  if (missed.length > 0) {
    await db
      .update(reminder)
      .set({ notifiedAt: null })
      .where(inArray(reminder.id, missed));
  }
  if (missedMoved.length > 0) {
    await db
      .update(reminderOccurrence)
      .set({ notifiedAt: null })
      .where(inArray(reminderOccurrence.id, missedMoved));
  }
}

let started = false;

/** Starts the once-a-minute check in this server process. */
export function startReminderScheduler() {
  if (started) return;
  started = true;
  const run = () =>
    tick().catch((error) => console.error("[reminders] tick failed", error));
  const checkCycles = () => {
    if (vapidPublicKey()) {
      void sendCycleCheckIns().catch((error) =>
        console.error("[cycle] check-in failed", error),
      );
    }
  };
  checkCycles();
  setInterval(checkCycles, 5 * TICK_MS).unref();
  void run();
  setInterval(run, TICK_MS).unref();
}
