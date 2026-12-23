import { TZDate } from "@date-fns/tz";
import {
  addDays,
  addMonths,
  addWeeks,
  addYears,
  differenceInCalendarDays,
  differenceInCalendarWeeks,
  getDaysInMonth,
} from "date-fns";
import { z } from "zod";

/**
 * How a series repeats, like Outlook's recurrence: every N days, weeks,
 * months or years; on some weekdays every N weeks; on some days of the month
 * every N months; or on the first/second/third/fourth/last weekday of every
 * N months. `every` left out is 1; weeks and months count from the series'
 * first time. Or spaced, for revising: the first time, then once each that
 * many days after it ("after 1, 4, 14 and 30 days"), and done. Shared by the
 * browser (quick add, the dialog) and the server.
 */
export type Repeat =
  | { kind: "interval"; every: number; unit: RepeatUnit }
  /** 0 is Sunday. */
  | { kind: "weekdays"; days: number[]; every?: number }
  /** 1 to 31; a day past the month's end means its last day. */
  | { kind: "monthdays"; days: number[]; every?: number }
  /** `nth` 1 to 4, or -1 for the last; `day` 0 is Sunday. */
  | { kind: "nthweekday"; nth: number; day: number; every?: number }
  /** Days after the first time, rising; the series ends after the last. */
  | { kind: "spaced"; days: number[] };

export type RepeatUnit = "day" | "week" | "month" | "year";

/** When a series stops: on a day (ISO, the end of it), after N times, or never. */
export type RepeatEnd =
  | { kind: "never" }
  | { kind: "until"; until: string }
  | { kind: "count"; count: number };

export const repeatEndSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("never") }),
  z.object({
    kind: z.literal("until"),
    until: z.iso.datetime({ offset: true }),
  }),
  z.object({
    kind: z.literal("count"),
    count: z.number().int().min(1).max(999),
  }),
]);

/** Dated rows Reminders shows at first, and adds per "Load more". */
export const REMINDERS_PAGE = 30;
/** The most rows one listing of reminders returns. */
export const REMINDERS_MAX = 1000;

/** The Reminders views that aren't a category: everything, and no category. */
export const REMINDERS_ALL = "all";
export const UNCATEGORIZED = "uncategorized";

/** A new revision's review gaps until the user picks their own. */
export const DEFAULT_REVIEW_DAYS = [1, 4, 14, 30];

/** A new series ends this many months after its first time unless set. */
export const DEFAULT_SERIES_MONTHS = 6;

/**
 * The default end: the end of the day six months after `start`, in
 * `timeZone` (this browser's when left out).
 */
export function defaultRepeatEnd(start: Date, timeZone?: string): RepeatEnd {
  return endAfterMonths(start, DEFAULT_SERIES_MONTHS, timeZone);
}

/** A new series' end: six months on, or none for a spaced one (it stops). */
export function defaultEndFor(
  repeat: Repeat,
  start: Date,
  timeZone?: string,
): RepeatEnd {
  return repeat.kind === "spaced"
    ? { kind: "never" }
    : defaultRepeatEnd(start, timeZone);
}

function endAfterMonths(
  start: Date,
  months: number,
  timeZone?: string,
): RepeatEnd {
  const zoned = timeZone
    ? new TZDate(start.getTime(), timeZone)
    : new Date(start.getTime());
  const until = addMonths(zoned, months);
  until.setHours(23, 59, 59, 999);
  return { kind: "until", until: new Date(until.getTime()).toISOString() };
}

const sortedDays = (min: number, max: number) =>
  z
    .array(z.number().int().min(min).max(max))
    .min(1)
    .max(31)
    .transform((days) => [...new Set(days)].sort((a, b) => a - b));

export const repeatSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("interval"),
    every: z.number().int().min(1).max(365),
    unit: z.enum(["day", "week", "month", "year"]),
  }),
  z.object({
    kind: z.literal("weekdays"),
    days: sortedDays(0, 6),
    every: z.number().int().min(2).max(52).optional(),
  }),
  z.object({
    kind: z.literal("monthdays"),
    days: sortedDays(1, 31),
    every: z.number().int().min(2).max(12).optional(),
  }),
  z.object({
    kind: z.literal("nthweekday"),
    nth: z
      .number()
      .int()
      .min(-1)
      .max(4)
      .refine((n) => n !== 0, "1 to 4, or -1 for the last"),
    day: z.number().int().min(0).max(6),
    every: z.number().int().min(2).max(12).optional(),
  }),
  z.object({ kind: z.literal("spaced"), days: sortedDays(1, 3650) }),
]);

/** Review gaps in days, as a revision and the settings take them. */
export const reviewDaysSchema = sortedDays(1, 3650);

/** A named set of review gaps: one of the app's, or one the user saved. */
export type ReviewSet = { name: string; days: number[] };

/** The most review sets a user can save. */
export const REVIEW_SETS_MAX = 20;

/** The user's own review sets, as Settings saves them. */
export const reviewSetsSchema = z
  .array(
    z.object({
      name: z.string().trim().min(1).max(40),
      days: reviewDaysSchema,
    }),
  )
  .max(REVIEW_SETS_MAX);

/** Ready-made review sets, from quick to long-term. */
export const REVIEW_PRESETS: ReviewSet[] = [
  { name: "Exam soon", days: [1, 2, 4, 7] },
  { name: "Doubling", days: [1, 2, 4, 8, 16, 32] },
  { name: "Standard", days: [1, 4, 14, 30] },
  { name: "Steady", days: [1, 3, 7, 14, 30, 60] },
  { name: "Long-term", days: [1, 7, 30, 90] },
  { name: "Lifelong", days: [1, 7, 30, 90, 180, 365] },
];

const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const WEEKDAY_NAMES = [
  "Sun",
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
] as const;
export const WEEKDAY_FULL_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;
/** The `nth` of a "first Monday" rule, by its value. */
export const NTH_NAMES: Record<number, string> = {
  1: "first",
  2: "second",
  3: "third",
  4: "fourth",
  [-1]: "last",
};

function list(items: string[]) {
  return items.length < 2
    ? items.join("")
    : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

function ordinal(n: number) {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}

/**
 * "every 2 days", "every Mon and Thu", "every 2 weeks on Mon",
 * "every month on the 2nd and 15th", "every 3 months on the last Friday".
 * `parseRepeat` reads each of these back.
 */
export function describeRepeat(repeat: Repeat) {
  if (repeat.kind === "interval") {
    if (repeat.every === 1) return `every ${repeat.unit}`;
    if (repeat.every === 2 && repeat.unit === "day") return "every other day";
    return `every ${repeat.every} ${repeat.unit}s`;
  }
  const months = (every = 1) => (every > 1 ? `${every} months` : "month");
  if (repeat.kind === "weekdays") {
    const days = list(repeat.days.map((d) => WEEKDAY_NAMES[d]));
    if (repeat.every && repeat.every > 1) {
      return `every ${repeat.every} weeks on ${days}`;
    }
    const key = repeat.days.join();
    if (key === "1,2,3,4,5") return "every weekday";
    if (key === "0,6") return "every weekend";
    if (repeat.days.length === 7) return "every day";
    return `every ${days}`;
  }
  if (repeat.kind === "spaced") {
    // One gap alone would read as a date ("after 7 days"), so say "review".
    if (repeat.days.length === 1) {
      const [day] = repeat.days;
      return `review after ${day} ${day === 1 ? "day" : "days"}`;
    }
    return `after ${list(repeat.days.map(String))} days`;
  }
  if (repeat.kind === "nthweekday") {
    return `every ${months(repeat.every)} on the ${NTH_NAMES[repeat.nth]} ${WEEKDAY_FULL_NAMES[repeat.day]}`;
  }
  return `every ${months(repeat.every)} on the ${list(repeat.days.map(ordinal))}`;
}

/* ------------------------------------------------------------------------ */
/*                                  Parsing                                 */
/* ------------------------------------------------------------------------ */

const UNIT = "(day|week|month|year|fortnight)s?";
const WEEKDAY = "(?:sun|mon|tue|wed|thu|fri|sat)[a-z]*";
const DAY_NUMBER = "\\d{1,2}(?:st|nd|rd|th)?";
const JOIN = "\\s*(?:,|\\band\\b|&|\\+)\\s*";

const NTH = "(first|second|third|fourth|last|1st|2nd|3rd|4th)";
/** "every month", "every 3 months", "every other month", "monthly". */
const EVERY_MONTHS =
  "(?:every\\s+(?:(\\d{1,2}|other)\\s+months?|month)|monthly)";
/** "every week", "every 2 weeks", "every other week", "weekly". */
const EVERY_WEEKS = "(?:every\\s+(?:(\\d{1,2}|other)\\s+weeks?|week)|weekly)";

/** "other" is 2, a number is itself, nothing is 1. */
function countOf(text: string | undefined) {
  if (!text) return 1;
  return text.toLowerCase() === "other" ? 2 : Number(text);
}

/** Phrases, longest first; each returns the rule from its match. */
const PATTERNS: [RegExp, (m: RegExpExecArray) => Repeat | null][] = [
  // "after 1, 4, 14 and 30 days", "review after 1, 7 days" (two or more;
  // one is just a date)
  [
    new RegExp(
      `\\b(?:review\\s+)?(?:then\\s+)?after\\s+(\\d{1,4}(?:${JOIN}\\d{1,4})+)\\s+days\\b`,
      "i",
    ),
    (m) => spaced(m[1]),
  ],
  // "review after 7 days": one review, which needs the word
  [/\breview\s+after\s+(\d{1,4})\s+days?\b/i, (m) => spaced(m[1])],
  // "1d 4d 14d 30d", "1d, 7d, 30d, 90d"
  [
    new RegExp(`\\b(\\d{1,4}d(?:(?:${JOIN}|\\s+)\\d{1,4}d)+)\\b`, "i"),
    (m) => spaced(m[1]),
  ],
  // "every month on the first Monday", "every 3 months on the last fri"
  [
    new RegExp(
      `\\b${EVERY_MONTHS}\\s+on\\s+(?:the\\s+)?${NTH}\\s+(${WEEKDAY})\\b`,
      "i",
    ),
    (m) => nthWeekday(m[2], m[3], countOf(m[1])),
  ],
  // "the first Monday of every month", "last friday of each month"
  [
    new RegExp(
      `\\b(?:on\\s+)?(?:the\\s+)?${NTH}\\s+(${WEEKDAY})\\s+of\\s+(?:every|each|the)\\s+month\\b`,
      "i",
    ),
    (m) => nthWeekday(m[1], m[2], 1),
  ],
  // "every 2 weeks on Mon and Thu", "weekly on friday"
  [
    new RegExp(
      `\\b${EVERY_WEEKS}\\s+on\\s+(${WEEKDAY}(?:${JOIN}${WEEKDAY})*)\\b`,
      "i",
    ),
    (m) => weekdays(m[2], countOf(m[1])),
  ],
  // "every month on the 2nd and 15th", "every 2 months on 2, 5"
  [
    new RegExp(
      `\\b${EVERY_MONTHS}\\s+on\\s+(?:the\\s+)?(${DAY_NUMBER}(?:${JOIN}(?:the\\s+)?${DAY_NUMBER})*)\\b`,
      "i",
    ),
    (m) => monthdays(m[2], countOf(m[1])),
  ],
  // "on the 2nd and 15th of every month", "the 5th of each month"
  [
    new RegExp(
      `\\b(?:on\\s+)?(?:the\\s+)?(${DAY_NUMBER}(?:${JOIN}(?:the\\s+)?${DAY_NUMBER})*)\\s+of\\s+(?:every|each|the)\\s+month\\b`,
      "i",
    ),
    (m) => monthdays(m[1]),
  ],
  // "every other day", "every alternate week", "alternate days"
  [
    new RegExp(`\\b(?:every\\s+)?(?:other|alternate)\\s+${UNIT}\\b`, "i"),
    (m) => interval(2, m[1]),
  ],
  // "every 2 days", "every 3 weeks"
  [
    new RegExp(`\\bevery\\s+(\\d{1,3})\\s+${UNIT}\\b`, "i"),
    (m) => interval(Number(m[1]), m[2]),
  ],
  // "every weekday", "on weekdays", "every weekend"
  [
    /\b(?:every|on)\s+(weekday|weekend)s?\b/i,
    (m) => ({
      kind: "weekdays",
      days: m[1].toLowerCase() === "weekday" ? [1, 2, 3, 4, 5] : [0, 6],
    }),
  ],
  // "every day", "every week", "every month" (before weekdays, where
  // "month" would read as "Mon")
  [new RegExp(`\\bevery\\s+${UNIT}\\b`, "i"), (m) => interval(1, m[1])],
  // "every Mon and Thu", "every monday, wednesday"
  [
    new RegExp(`\\bevery\\s+(${WEEKDAY}(?:${JOIN}${WEEKDAY})*)\\b`, "i"),
    (m) => weekdays(m[1]),
  ],
  // "every 2, 5, 7, 9, 12" (days of the month)
  [
    new RegExp(
      `\\bevery\\s+(${DAY_NUMBER}(?:${JOIN}${DAY_NUMBER})*)\\b(?!\\s*(?:${UNIT}|am\\b|pm\\b|:|h\\b|o'?clock))`,
      "i",
    ),
    (m) => monthdays(m[1]),
  ],
  // "daily", "weekly"...
  [
    /\b(daily|everyday|weekly|fortnightly|monthly|yearly|annually)\b/i,
    (m) => {
      const word = m[1].toLowerCase();
      if (word === "daily" || word === "everyday") return interval(1, "day");
      if (word === "annually") return interval(1, "year");
      return interval(1, word.replace(/ly$/, ""));
    },
  ],
];

function interval(every: number, unit: string): Repeat | null {
  const name = unit.toLowerCase();
  if (name === "fortnight")
    return { kind: "interval", every: every * 2, unit: "week" };
  const parsed = repeatSchema.safeParse({
    kind: "interval",
    every,
    unit: name,
  });
  return parsed.success ? parsed.data : null;
}

function weekdays(text: string, every = 1): Repeat | null {
  const days = [
    ...text.toLowerCase().matchAll(/sun|mon|tue|wed|thu|fri|sat/g),
  ].map((m) => WEEKDAYS.indexOf(m[0]));
  const parsed = repeatSchema.safeParse({
    kind: "weekdays",
    days,
    ...(every > 1 ? { every } : {}),
  });
  return parsed.success ? parsed.data : null;
}

function monthdays(text: string, every = 1): Repeat | null {
  const days = [...text.matchAll(/\d{1,2}/g)].map((m) => Number(m[0]));
  const parsed = repeatSchema.safeParse({
    kind: "monthdays",
    days,
    ...(every > 1 ? { every } : {}),
  });
  return parsed.success ? parsed.data : null;
}

function spaced(text: string): Repeat | null {
  const days = [...text.matchAll(/\d{1,4}/g)].map((m) => Number(m[0]));
  const parsed = repeatSchema.safeParse({ kind: "spaced", days });
  return parsed.success ? parsed.data : null;
}

function nthWeekday(nth: string, day: string, every: number): Repeat | null {
  const word = nth.toLowerCase();
  const n =
    word === "last"
      ? -1
      : ["first", "second", "third", "fourth"].indexOf(word) + 1 ||
        Number.parseInt(word, 10);
  const parsed = repeatSchema.safeParse({
    kind: "nthweekday",
    nth: n,
    day: WEEKDAYS.indexOf(day.slice(0, 3).toLowerCase()),
    ...(every > 1 ? { every } : {}),
  });
  return parsed.success ? parsed.data : null;
}

/**
 * Finds a repeat phrase in `text` ("water plants every 2 days 8am") and
 * returns the rule and the text without it.
 */
export function extractRepeat(text: string): {
  repeat: Repeat | null;
  rest: string;
} {
  for (const [pattern, toRule] of PATTERNS) {
    const match = pattern.exec(text);
    if (!match) continue;
    const repeat = toRule(match);
    if (!repeat) continue;
    const rest = (
      text.slice(0, match.index) + text.slice(match.index + match[0].length)
    )
      .replace(/\s{2,}/g, " ")
      .trim();
    return { repeat, rest };
  }
  return { repeat: null, rest: text };
}

/** Reads a repeat on its own ("every 2, 5, 7"), for the dialog's field. */
export function parseRepeat(text: string): Repeat | null {
  const { repeat, rest } = extractRepeat(text.trim());
  return repeat && !/\w/.test(rest) ? repeat : null;
}

/* ------------------------------------------------------------------------ */
/*                                Occurrences                               */
/* ------------------------------------------------------------------------ */

/** Whole months from `a` to `b`, in their zone. */
function monthsApart(a: Date, b: Date) {
  return (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth();
}

/** `n` is a multiple of `every` (both ways from the start). */
function onBeat(n: number, every = 1) {
  return every <= 1 || ((n % every) + every) % every === 0;
}

/**
 * Whether `date` (already in the zone) falls on a day the rule allows,
 * counting weeks and months from `anchor` (the series' first time).
 */
function onRuleDay(date: Date, repeat: Repeat, anchor: Date) {
  if (repeat.kind === "weekdays") {
    return (
      repeat.days.includes(date.getDay()) &&
      onBeat(differenceInCalendarWeeks(date, anchor), repeat.every)
    );
  }
  if (repeat.kind === "monthdays") {
    const last = getDaysInMonth(date);
    return (
      repeat.days.some((day) => Math.min(day, last) === date.getDate()) &&
      onBeat(monthsApart(anchor, date), repeat.every)
    );
  }
  if (repeat.kind === "nthweekday") {
    if (date.getDay() !== repeat.day) return false;
    const inMonth =
      repeat.nth === -1
        ? date.getDate() + 7 > getDaysInMonth(date)
        : Math.ceil(date.getDate() / 7) === repeat.nth;
    return inMonth && onBeat(monthsApart(anchor, date), repeat.every);
  }
  if (repeat.kind === "spaced") {
    const day = differenceInCalendarDays(date, anchor);
    return day === 0 || repeat.days.includes(day);
  }
  return true;
}

function step(date: TZDate, repeat: Repeat & { kind: "interval" }) {
  if (repeat.unit === "day") return addDays(date, repeat.every);
  if (repeat.unit === "week") return addWeeks(date, repeat.every);
  if (repeat.unit === "month") return addMonths(date, repeat.every);
  return addYears(date, repeat.every);
}

/**
 * The first time after `after` the reminder comes back, counting on from
 * `from` and keeping its time of day in `timeZone` (so 09:00 stays 09:00
 * across daylight saving).
 */
export function nextOccurrence(
  from: Date,
  repeat: Repeat,
  timeZone: string,
  after: Date,
): Date {
  let date = new TZDate(from.getTime(), timeZone);
  const anchor = date;
  if (repeat.kind === "spaced") {
    const times = spacedTimes(anchor, repeat.days);
    return times.find((at) => at > after) ?? times[times.length - 1];
  }
  if (repeat.kind === "interval") {
    // Months and years step from the start, so the 31st stays the 31st
    // where the month has one.
    const start = date;
    for (let n = 1; n < 20_000; n++) {
      const next = step(start, { ...repeat, every: repeat.every * n });
      if (next > after) return new Date(next.getTime());
    }
    return new Date(step(date, repeat).getTime());
  }
  // Jump close to `after` first, so a long-missed reminder doesn't walk
  // every day in between.
  if (after > date) {
    const gap = Math.floor((after.getTime() - date.getTime()) / 86_400_000);
    if (gap > 1) date = addDays(date, gap - 1);
  }
  // A year of weeks or months apart, at most, plus slack.
  for (let n = 0; n < 800; n++) {
    date = addDays(date, 1);
    if (date > after && onRuleDay(date, repeat, anchor)) {
      return new Date(date.getTime());
    }
  }
  return new Date(date.getTime());
}

/**
 * Where a new repeating reminder starts: `due` when it is on a rule day and
 * still ahead, else the next rule day after it.
 */
export function firstOccurrence(
  due: Date,
  repeat: Repeat,
  timeZone: string,
  now: Date,
) {
  // A spaced one counts from the time picked, whatever day it is.
  if (repeat.kind === "spaced") return due;
  const zoned = new TZDate(due.getTime(), timeZone);
  if (due > now && onRuleDay(zoned, repeat, zoned)) return due;
  return nextOccurrence(due, repeat, timeZone, due > now ? due : now);
}

/**
 * Every time of a series in order, from its first: `start` when on a rule
 * day, then each one the rule gives, with its 1-based number. Stops at the
 * series' end.
 */
export function* seriesTimes(
  start: Date,
  repeat: Repeat,
  timeZone: string,
  end: { until: Date | null; count: number | null },
): Generator<{ at: Date; n: number }> {
  const first = new TZDate(start.getTime(), timeZone);
  let n = 0;
  const done = (at: Date) =>
    (end.until !== null && at > end.until) ||
    (end.count !== null && n >= end.count);
  if (repeat.kind === "spaced") {
    for (const at of spacedTimes(first, repeat.days)) {
      if (done(at)) return;
      n++;
      yield { at, n };
    }
    return;
  }
  if (repeat.kind === "interval") {
    for (let k = 0; k < 100_000; k++) {
      const at = new Date(
        step(first, { ...repeat, every: repeat.every * k }).getTime(),
      );
      if (done(at)) return;
      n++;
      yield { at, n };
    }
    return;
  }
  let date = first;
  for (let k = 0; k < 100_000; k++) {
    if (onRuleDay(date, repeat, first)) {
      const at = new Date(date.getTime());
      if (done(at)) return;
      n++;
      yield { at, n };
    }
    date = addDays(date, 1);
  }
}

/** A spaced series' times: the first, then that many days after it. */
function spacedTimes(first: TZDate, days: number[]) {
  return [0, ...days].map((day) => new Date(addDays(first, day).getTime()));
}
