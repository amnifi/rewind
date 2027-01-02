import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { decideCycleHome } from "@/lib/cycle-shares";
import { type PushMessage, sendPush } from "@/lib/push";
import { isValidZone } from "@/lib/time-zone";

const hours = [9, 13, 18];
const AFTERNOON = 1;

// A stable random minute in each two-hour window, even across restarts.
// Allow ten minutes for a delayed tick without catching up overnight.
export function dueSlot(id: string, day: string, minute: number) {
  const slot = hours.findIndex(
    (hour) => minute >= hour * 60 && minute < hour * 60 + 120,
  );
  if (slot < 0) return null;
  const seed = createHash("sha256").update(`${id}:${day}:${slot}`).digest();
  const due = hours[slot] * 60 + (seed.readUInt32BE() % 111);
  return minute >= due && minute < due + 10 ? slot : null;
}

type Status = { mood_due: boolean; period_due: boolean };

export function checkInMessage(
  day: string,
  slot: number,
  status: Status,
): PushMessage | null {
  const period = slot === AFTERNOON && status.period_due;
  if (!period && !status.mood_due) return null;
  return {
    title: period ? "Has your period ended?" : "How are you feeling today?",
    body: period
      ? status.mood_due
        ? "Mark it as ended or log today’s flow and mood."
        : "Mark it as ended or update today’s flow."
      : "Tap to log today’s mood.",
    url: `/app/cycle/calendar?checkin=${day}-${slot}`,
    tag: "cycle-check-in",
  };
}

// Read the current log and actual open period at claim time. The owner cursor
// prevents duplicate sends from overlapping ticks or multiple app servers.
async function claimCheckIn(id: string, day: string, slot: number, now: Date) {
  const result = await db.execute<Status & { attempts: number }>(sql`
    with status as (
      select c.mood_check_ins_enabled is not false and not exists (
        select 1 from cycle_day_log
        where user_id = owner.owner_id and date = ${day} and mood is not null
      ) as mood_due, c.period_check_ins_enabled is not false and coalesce((
        select end_date is null and start_date <= ${day}::date - 3
        from cycle_period
        where user_id = owner.owner_id and start_date <= ${day}
        order by start_date desc limit 1
      ), false) as period_due
      from (select ${id}::text as owner_id) owner
      left join cycle_settings c on c.user_id = owner.owner_id
    ), claimed as (
      insert into cycle_check_in (user_id, day, slot)
      select ${id}, ${day}::date, ${slot}::integer from status
      where (mood_due or (period_due and ${slot}::integer = ${AFTERNOON}))
      on conflict (user_id) do update set
        day = excluded.day, slot = excluded.slot, retry_at = null,
        attempts = case when (cycle_check_in.day, cycle_check_in.slot) = (excluded.day, excluded.slot)
          then cycle_check_in.attempts + 1 else 1 end
      where (cycle_check_in.day, cycle_check_in.slot) < (excluded.day, excluded.slot)
        or ((cycle_check_in.day, cycle_check_in.slot) = (excluded.day, excluded.slot)
          and cycle_check_in.attempts = 1 and cycle_check_in.retry_at <= ${now})
      returning attempts
    )
    select status.*, claimed.attempts from status cross join claimed
  `);
  return result.rows[0];
}

export function localClock(now: Date, zone: string | null) {
  if (!isValidZone(zone)) return null;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const part = (type: string) =>
    parts.find((p) => p.type === type)?.value ?? "";
  return {
    day: `${part("year")}-${part("month")}-${part("day")}`,
    minute: Number(part("hour")) * 60 + Number(part("minute")),
  };
}

// Retry on the next tick only if no device accepted the first send. A fresh
// claim rechecks the log, latest period and switches inside the same slot.
export async function deliverCheckIn(
  id: string,
  zone: string | null,
  now: Date,
  send = sendPush,
) {
  const clock = localClock(now, zone);
  if (!clock) return;
  const { day, minute } = clock;
  const slot = dueSlot(id, day, minute);
  if (slot === null) return;
  const status = await claimCheckIn(id, day, slot, now);
  const message = status && checkInMessage(day, slot, status);
  if (!message) return;
  const delivered = await send(id, message, 600);
  if (delivered === 0 && status.attempts === 1) {
    await db.execute(sql`
      update cycle_check_in set retry_at = ${now}::timestamptz + interval '1 minute'
      where user_id = ${id} and day = ${day} and slot = ${slot} and attempts = 1
    `);
  }
}

export async function sendCycleCheckIns() {
  const owners = await db.execute<{
    id: string;
    time_zone: string | null;
    gender: string | null;
  }>(sql`
    select distinct u.id, u.time_zone, u.gender
    from push_subscription p
    join "session" s on s.id = p.session_id and s.expires_at > now()
    join "user" u on u.id = p.user_id
    left join cycle_settings c on c.user_id = u.id
    where (c.mood_check_ins_enabled is not false or c.period_check_ins_enabled is not false)
      and (exists (select 1 from cycle_period where user_id = u.id)
       or exists (select 1 from cycle_day_log where user_id = u.id))
  `);
  for (const { id, time_zone, gender } of owners.rows) {
    if (!decideCycleHome(gender, []).ownTracking) continue;
    try {
      await deliverCheckIn(id, time_zone, new Date());
    } catch (error) {
      console.error("[cycle] delivery failed", error);
    }
  }
}
