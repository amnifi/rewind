import * as chrono from "chrono-node";
import {
  addHours,
  differenceInCalendarDays,
  endOfDay,
  format,
  isSameYear,
  min,
  set,
  startOfHour,
} from "date-fns";
import type { DateFormat } from "@/lib/date-format";
import {
  describeRepeat,
  extractRepeat,
  firstOccurrence,
  type Repeat,
  type RepeatEnd,
} from "@/lib/reminder-repeat";
import type { ReminderRow } from "@/lib/reminders";

/** A date-only reminder ("tomorrow") alerts at this hour, like Reminders. */
export const DEFAULT_HOUR = 9;

/**
 * The time for a date with no time of day: 09:00, or for today once that
 * has gone by, the next whole hour (no later than 23:59), so "today" at
 * 10 pm means 11 pm rather than a time already past.
 */
export function defaultTimeOn(day: Date, now: Date) {
  const at = set(day, {
    hours: DEFAULT_HOUR,
    minutes: 0,
    seconds: 0,
    milliseconds: 0,
  });
  if (at > now || differenceInCalendarDays(day, now) !== 0) return at;
  return min([
    startOfHour(addHours(now, 1)),
    set(endOfDay(now), { seconds: 0, milliseconds: 0 }),
  ]);
}

export type Parsed = {
  title: string;
  dueAt: Date | null;
  repeat: Repeat | null;
};

/** The zone this browser keeps repeats in. */
export function browserTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/**
 * Splits "call mom tomorrow 5pm" into a title and a moment, in this
 * browser's time zone. Times without a day mean the next one to come. A
 * repeat ("every 2 days", "every Mon and Thu", "every 2, 5, 12") is taken
 * out first; with no time it starts at the next day it allows, at 09:00.
 */
export function parseReminder(text: string, now = new Date()): Parsed {
  const { repeat, rest } = extractRepeat(text);
  const [hit] = chrono.parse(rest, now, { forwardDate: true });
  if (!hit) {
    const title = rest.trim() || text.trim();
    if (!repeat) return { title, dueAt: null, repeat: null };
    const start = set(now, {
      hours: DEFAULT_HOUR,
      minutes: 0,
      seconds: 0,
      milliseconds: 0,
    });
    return {
      title,
      dueAt: firstOccurrence(start, repeat, browserTimeZone(), now),
      repeat,
    };
  }
  const title = (
    rest.slice(0, hit.index) + rest.slice(hit.index + hit.text.length)
  )
    // "call mom at" / "pay rent on" lose their dangling word.
    .replace(/\s+(?:at|on|by|in)\s*$/i, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  let due = hit.start.date();
  if (!hit.start.isCertain("hour")) due = defaultTimeOn(due, now);
  return {
    title: title || text.trim(),
    dueAt: repeat ? firstOccurrence(due, repeat, browserTimeZone(), now) : due,
    repeat,
  };
}

/** "Today 17:00", "Tomorrow 09:00", "Mon 09:00", "3 Nov 09:00", in `f`. */
export function formatDue(due: Date, now: Date, f: DateFormat) {
  const days = differenceInCalendarDays(due, now);
  const time = format(due, f.time);
  if (days === 0) return `Today ${time}`;
  if (days === 1) return `Tomorrow ${time}`;
  if (days === -1) return `Yesterday ${time}`;
  if (days > 1 && days < 7) return `${format(due, "EEE")} ${time}`;
  return `${format(due, isSameYear(due, now) ? f.dayMonth : f.dayMonthYear)} ${time}`;
}

/** How late an overdue time is: "Today 09:00", "Yesterday 09:00", "3 days ago". */
export function formatOverdue(due: Date, now: Date, f: DateFormat) {
  const days = differenceInCalendarDays(now, due);
  return days >= 2 ? `${days} days ago` : formatDue(due, now, f);
}

/** "until 26 Apr", "10 times" or "no end", for a series' end. */
export function describeEnd(end: RepeatEnd, f: DateFormat, now = new Date()) {
  if (end.kind === "never") return "no end";
  if (end.kind === "count")
    return end.count === 1 ? "once" : `${end.count} times`;
  const until = new Date(end.until);
  return `until ${format(until, isSameYear(until, now) ? f.dayMonth : f.dayMonthYear)}`;
}

/** "Every other day · 3 of 10" or "Every Mon · until 26 Apr". */
export function seriesLabel(row: ReminderRow, now: Date, f: DateFormat) {
  if (!row.repeat) return "";
  if (row.repeat.kind === "spaced") {
    const total = row.repeat.days.length + 1;
    return row.occurrence ? `Review ${row.occurrence} of ${total}` : "Review";
  }
  const rule = describeRepeat(row.repeat);
  const parts = [rule.charAt(0).toUpperCase() + rule.slice(1)];
  const end = row.repeatEnd;
  if (end?.kind === "count" && row.occurrence) {
    parts.push(`${row.occurrence} of ${end.count}`);
  } else if (end) parts.push(describeEnd(end, f, now));
  return parts.join(" · ");
}
