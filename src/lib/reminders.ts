import { TZDate } from "@date-fns/tz";
import { addDays, differenceInCalendarDays } from "date-fns";
import {
  and,
  asc,
  desc,
  eq,
  exists,
  gt,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  notExists,
  or,
  sql,
} from "drizzle-orm";
import { db } from "@/db";
import { itemCategory, reminder, reminderOccurrence } from "@/db/schema";
import {
  type Category,
  categoriesOf,
  changeItemCategories,
  copyReminderCategories,
} from "@/lib/categories";
import { linksOf } from "@/lib/reminder-links";
import {
  defaultEndFor,
  firstOccurrence,
  REMINDERS_ALL,
  REMINDERS_MAX,
  REMINDERS_PAGE,
  type Repeat,
  type RepeatEnd,
  seriesTimes,
  UNCATEGORIZED,
} from "@/lib/reminder-repeat";
import { getReminderSettings } from "@/lib/reminder-settings";
import type { Space } from "@/lib/space";
import { updateTimeZone } from "@/lib/time-zone";

/**
 * Which times of a series a change or delete applies to, like Outlook: the
 * one picked, it and every later one, or the whole series.
 */
export type SeriesScope = "this" | "following" | "all";

/** What Reminders needs per row; times as ISO strings for the browser. */
export type ReminderRow = {
  /**
   * The row's key, which the actions take: the reminder's id, plus
   * `@<time>` for one time of a series (see `occurrenceRef`).
   */
  id: string;
  /** The series this is one time of; null for a one-off. */
  seriesId: string | null;
  /** The time the series' rule gives this one, before any move. */
  occursAt: string | null;
  /** Its number in the series, from 1, when known. */
  occurrence: number | null;
  title: string;
  notes: string;
  dueAt: string | null;
  remind: boolean;
  completedAt: string | null;
  /** `icon:<name>` or an emoji; null shows the default icon. */
  avatar: string | null;
  /** `#rrggbb`; null is neutral. */
  avatarColor: string | null;
  /** The series' rule; null for a one-off. */
  repeat: Repeat | null;
  /**
   * A revision's reviews checked off so far, of all it has; null for
   * anything else. Set on open rows only.
   */
  progress: { done: number; total: number } | null;
  /** When the series stops; null for a one-off. */
  repeatEnd: RepeatEnd | null;
  note: { id: string; title: string } | null;
  doc: { id: string; title: string } | null;
  /** The user's categories on it (a series' times share the series'). */
  categories: Category[];
};

export { REMINDERS_MAX, REMINDERS_PAGE };

/** How many dated rows `?count=` (from "Load more") asks for. */
export function reminderPageSize(count: string | string[] | undefined) {
  const n = Number(Array.isArray(count) ? count[0] : count);
  return Number.isInteger(n) && n > 0
    ? Math.min(n, REMINDERS_MAX)
    : REMINDERS_PAGE;
}

/**
 * The user's reminders in `space`: Reminders, Home and the badge list the
 * space you're in, and new ones land there. Each stays private to its owner.
 */
function remindersIn(userId: string, space: Space) {
  return and(
    eq(reminder.userId, userId),
    space
      ? eq(reminder.organizationId, space.id)
      : isNull(reminder.organizationId),
  );
}

/**
 * Ids of the user's categories that hold a live reminder in `space`, so the
 * Revise page shows cards only for categories used here.
 */
export async function reminderCategoryIdsIn(userId: string, space: Space) {
  const rows = await db
    .selectDistinct({ id: itemCategory.categoryId })
    .from(itemCategory)
    .innerJoin(reminder, eq(reminder.id, itemCategory.reminderId))
    .where(
      and(
        eq(itemCategory.userId, userId),
        remindersIn(userId, space),
        isNull(reminder.deletedAt),
      ),
    );
  return new Set(rows.map((row) => row.id));
}

/** A row's key for one time of a series. */
export function occurrenceRef(id: string, occursAt: Date) {
  return `${id}@${occursAt.toISOString()}`;
}

/** Splits a row key into the reminder's id and the time, if any. */
export function parseReminderRef(ref: string) {
  const at = ref.indexOf("@");
  if (at < 0) return { id: ref, occursAt: null };
  const occursAt = new Date(ref.slice(at + 1));
  if (Number.isNaN(occursAt.getTime())) return null;
  return { id: ref.slice(0, at), occursAt };
}

const columns = {
  id: reminder.id,
  title: reminder.title,
  notes: reminder.notes,
  dueAt: reminder.dueAt,
  remindAt: reminder.remindAt,
  completedAt: reminder.completedAt,
  avatar: reminder.avatar,
  avatarColor: reminder.avatarColor,
  repeat: reminder.repeat,
  timeZone: reminder.timeZone,
  repeatUntil: reminder.repeatUntil,
  repeatCount: reminder.repeatCount,
  seriesRemind: reminder.remind,
  noteId: reminder.noteId,
  noteTitle: reminder.noteTitle,
  docId: reminder.docId,
  docTitle: reminder.docTitle,
};

type Listed = {
  id: string;
  title: string;
  notes: string;
  dueAt: Date | null;
  remindAt: Date | null;
  completedAt: Date | null;
  avatar: string | null;
  avatarColor: string | null;
  repeat: Repeat | null;
  timeZone: string | null;
  repeatUntil: Date | null;
  repeatCount: number | null;
  seriesRemind: boolean;
  noteId: string | null;
  noteTitle: string | null;
  docId: string | null;
  docTitle: string | null;
};

type Occurrence = typeof reminderOccurrence.$inferSelect;

function endOf(row: {
  repeatUntil: Date | null;
  repeatCount: number | null;
}): RepeatEnd {
  if (row.repeatCount !== null)
    return { kind: "count", count: row.repeatCount };
  if (row.repeatUntil !== null) {
    return { kind: "until", until: row.repeatUntil.toISOString() };
  }
  return { kind: "never" };
}

function endColumns(end: RepeatEnd) {
  return {
    repeatUntil: end.kind === "until" ? new Date(end.until) : null,
    repeatCount: end.kind === "count" ? end.count : null,
  };
}

function isSeries<T extends { repeat: Repeat | null; dueAt: Date | null }>(
  row: T,
): row is T & { repeat: Repeat; dueAt: Date } {
  return row.repeat !== null && row.dueAt !== null;
}

function toRow(row: Listed): ReminderRow {
  return {
    id: row.id,
    seriesId: null,
    occursAt: null,
    occurrence: null,
    title: row.title,
    notes: row.notes,
    dueAt: row.dueAt?.toISOString() ?? null,
    // Undated, there's no alert yet: the saved choice says what happens
    // once it gets a time.
    remind: row.dueAt ? row.remindAt !== null : row.seriesRemind,
    completedAt: row.completedAt?.toISOString() ?? null,
    avatar: row.avatar,
    avatarColor: row.avatarColor,
    repeat: null,
    repeatEnd: null,
    progress: null,
    ...linksOf(row),
    categories: [],
  };
}

/** One time of a series, with what that time changed applied. */
function occurrenceRow(
  row: Listed & { repeat: Repeat },
  occursAt: Date,
  n: number | null,
  change: Occurrence | undefined,
): ReminderRow {
  return {
    id: occurrenceRef(row.id, occursAt),
    seriesId: row.id,
    occursAt: occursAt.toISOString(),
    occurrence: n,
    title: change?.title ?? row.title,
    notes: change?.notes ?? row.notes,
    dueAt: (change?.dueAt ?? occursAt).toISOString(),
    remind: change?.remind ?? row.seriesRemind,
    completedAt: change?.completedAt?.toISOString() ?? null,
    avatar: row.avatar,
    avatarColor: row.avatarColor,
    repeat: row.repeat,
    repeatEnd: endOf(row),
    progress: null,
    ...linksOf(row),
    categories: [],
  };
}

type Dated = { at: Date; row: ReminderRow };

/**
 * The open times of a series from now on, up to `take` of them, with the
 * last one that went by unchecked first (older missed ones are let go, like
 * past events in a calendar). Moved ones sit at their new time, on top of
 * `take`, so the list isn't in time order until sorted.
 */
function expandSeries(
  row: Listed & { repeat: Repeat; dueAt: Date },
  changes: Occurrence[],
  now: Date,
  take: number,
): Dated[] {
  const byTime = new Map(changes.map((c) => [c.occursAt.getTime(), c]));
  const out: Dated[] = [];
  let missed: Dated | null = null;
  let ahead = 0;
  for (const { at, n } of seriesTimes(
    row.dueAt,
    row.repeat,
    row.timeZone ?? "UTC",
    { until: row.repeatUntil, count: row.repeatCount },
  )) {
    const change = byTime.get(at.getTime());
    if (change?.deletedAt || change?.completedAt) continue;
    const item = {
      at: change?.dueAt ?? at,
      row: occurrenceRow(row, at, n, change),
    };
    if (item.at < now && !change?.dueAt) {
      missed = item;
      continue;
    }
    out.push(item);
    // A moved time doesn't count: it may be later than the times after it.
    if (item.at >= now && !change?.dueAt && ++ahead >= take) break;
  }
  // Times moved from further on than the walk reached still show at their
  // new time (a time from next month moved to today).
  const reached = out.at(-1)?.row.occursAt;
  const last = reached ? new Date(reached).getTime() : -Infinity;
  for (const change of changes) {
    if (!change.dueAt || change.deletedAt || change.completedAt) continue;
    if (change.occursAt.getTime() <= last) continue;
    if (row.repeatUntil && change.occursAt > row.repeatUntil) continue;
    out.push({
      at: change.dueAt,
      row: occurrenceRow(row, change.occursAt, null, change),
    });
  }
  return missed ? [missed, ...out] : out;
}

/**
 * Only reminders in one category, or in none (`UNCATEGORIZED`). A repeating
 * reminder's categories sit on the series.
 */
function inCategory(userId: string, categoryId: string) {
  const carried = db
    .select({ id: itemCategory.id })
    .from(itemCategory)
    .where(
      and(
        eq(itemCategory.userId, userId),
        eq(itemCategory.reminderId, reminder.id),
        categoryId === UNCATEGORIZED
          ? undefined
          : eq(itemCategory.categoryId, categoryId),
      ),
    );
  return categoryId === UNCATEGORIZED ? notExists(carried) : exists(carried);
}

/**
 * Open reminders, soonest first: the first `limit` dated ones (each time of a
 * series is a row of its own; with `firstOfSeries` only its earliest open one,
 * and every reminder whatever `limit` says), then every undated one, all in
 * `category` when set; `more` says there are more dated ones. Also the latest
 * `doneLimit` completed ones, newest first, in `doneCategory` when set;
 * `doneMore` says there are older ones.
 */
export async function listReminders(
  userId: string,
  space: Space,
  {
    limit = REMINDERS_PAGE,
    doneLimit = REMINDERS_PAGE,
    firstOfSeries = false,
    category = REMINDERS_ALL,
    doneCategory = REMINDERS_ALL,
  }: {
    limit?: number;
    doneLimit?: number;
    firstOfSeries?: boolean;
    /** A category id, `UNCATEGORIZED` or `REMINDERS_ALL`. */
    category?: string;
    /** The same, for the completed ones. */
    doneCategory?: string;
  } = {},
) {
  // One row per series stays small, so that view is never cut short.
  const take = firstOfSeries
    ? Number.POSITIVE_INFINITY
    : Math.min(Math.max(limit, 1), REMINDERS_MAX);
  const doneTake = Math.min(Math.max(doneLimit, 1), REMINDERS_MAX);
  const now = new Date();
  const live = and(remindersIn(userId, space), isNull(reminder.deletedAt));
  const within = (scope: string) =>
    and(live, scope === REMINDERS_ALL ? undefined : inCategory(userId, scope));
  const doneIn = within(doneCategory);
  const [open, done, doneTimes] = await Promise.all([
    db
      .select(columns)
      .from(reminder)
      .where(and(within(category), isNull(reminder.completedAt)))
      .orderBy(
        sql`${reminder.dueAt} asc nulls last`,
        asc(reminder.position),
        asc(reminder.createdAt),
      ),
    db
      .select(columns)
      .from(reminder)
      .where(and(doneIn, isNotNull(reminder.completedAt)))
      .orderBy(desc(reminder.completedAt))
      .limit(doneTake + 1),
    db
      .select({ change: reminderOccurrence, ...columns })
      .from(reminderOccurrence)
      .innerJoin(reminder, eq(reminder.id, reminderOccurrence.reminderId))
      .where(
        and(
          doneIn,
          isNotNull(reminder.repeat),
          isNotNull(reminderOccurrence.completedAt),
          isNull(reminderOccurrence.deletedAt),
        ),
      )
      .orderBy(desc(reminderOccurrence.completedAt))
      .limit(doneTake + 1),
  ]);
  const seriesIds = open.filter(isSeries).map((row) => row.id);
  const changes = seriesIds.length
    ? await db
        .select()
        .from(reminderOccurrence)
        .where(inArray(reminderOccurrence.reminderId, seriesIds))
    : [];
  const changesOf = new Map<string, Occurrence[]>();
  for (const change of changes) {
    changesOf.set(change.reminderId, [
      ...(changesOf.get(change.reminderId) ?? []),
      change,
    ]);
  }

  const dated: Dated[] = [];
  const undated: ReminderRow[] = [];
  for (const row of open) {
    if (isSeries(row)) {
      const times = expandSeries(
        row,
        changesOf.get(row.id) ?? [],
        now,
        firstOfSeries ? 1 : take + 1,
      );
      if (firstOfSeries) {
        times.sort((a, b) => a.at.getTime() - b.at.getTime());
        times.splice(1);
      }
      dated.push(...times);
    } else if (row.dueAt) dated.push({ at: row.dueAt, row: toRow(row) });
    else undated.push(toRow(row));
  }
  dated.sort(
    (a, b) =>
      a.at.getTime() - b.at.getTime() || a.row.id.localeCompare(b.row.id),
  );

  const completed = [
    ...done.map((row) => toRow(row)),
    ...doneTimes.flatMap(({ change, ...row }) => {
      return row.repeat
        ? [
            occurrenceRow(
              { ...row, repeat: row.repeat },
              change.occursAt,
              null,
              change,
            ),
          ]
        : [];
    }),
  ].sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? ""));

  const openRows = [
    ...dated.slice(0, take).map((item) => item.row),
    ...undated,
  ];
  const doneRows = completed.slice(0, doneTake);
  const seriesOf = (row: ReminderRow) => row.seriesId ?? row.id;
  const tagged = await categoriesOf(
    userId,
    "reminder",
    [...openRows, ...doneRows].map(seriesOf),
  );
  const withCategories = (row: ReminderRow) => ({
    ...row,
    categories: tagged.get(seriesOf(row)) ?? [],
  });

  // A revision's reviews done so far, for its progress bar.
  const withProgress = (row: ReminderRow): ReminderRow => {
    if (row.repeat?.kind !== "spaced" || !row.seriesId) return row;
    const done = (changesOf.get(row.seriesId) ?? []).filter(
      (change) => change.completedAt && !change.deletedAt,
    ).length;
    return {
      ...row,
      progress: { done, total: row.repeat.days.length + 1 },
    };
  };

  return {
    open: openRows.map(withProgress).map(withCategories),
    done: doneRows.map(withCategories),
    more: dated.length > take,
    doneMore: completed.length > doneTake,
  };
}

/** The most times one calendar range lists. */
const CALENDAR_MAX = 2000;

/**
 * Every time of the user's reminders in `space` that falls in [from, to),
 * open and completed: one-offs at their time, each time of a series (moved
 * ones at their new time, deleted ones left out), in `category` when set.
 * For the Reminders calendar and the assistant; soonest first. A revision's
 * times carry its progress.
 */
export async function remindersBetween(
  userId: string,
  space: Space,
  from: Date,
  to: Date,
  category: string = REMINDERS_ALL,
) {
  const rows = await db
    .select(columns)
    .from(reminder)
    .where(
      and(
        remindersIn(userId, space),
        isNull(reminder.deletedAt),
        isNotNull(reminder.dueAt),
        // A series starting later can still have a time moved into range;
        // its walk stops at once, and its moves are checked below.
        or(
          isNotNull(reminder.repeat),
          and(gte(reminder.dueAt, from), lt(reminder.dueAt, to)),
        ),
        category === REMINDERS_ALL ? undefined : inCategory(userId, category),
      ),
    );
  const seriesIds = rows.filter(isSeries).map((row) => row.id);
  const changes = seriesIds.length
    ? await db
        .select()
        .from(reminderOccurrence)
        .where(inArray(reminderOccurrence.reminderId, seriesIds))
    : [];
  const changesOf = new Map<string, Occurrence[]>();
  for (const change of changes) {
    changesOf.set(change.reminderId, [
      ...(changesOf.get(change.reminderId) ?? []),
      change,
    ]);
  }
  const inRange = (at: Date) => at >= from && at < to;
  const out: Dated[] = [];
  for (const row of rows) {
    if (!isSeries(row)) {
      if (row.dueAt && inRange(row.dueAt)) {
        out.push({ at: row.dueAt, row: toRow(row) });
      }
      continue;
    }
    const own = changesOf.get(row.id) ?? [];
    const byTime = new Map(own.map((c) => [c.occursAt.getTime(), c]));
    const progress =
      row.repeat.kind === "spaced"
        ? {
            done: own.filter((c) => c.completedAt && !c.deletedAt).length,
            total: row.repeat.days.length + 1,
          }
        : null;
    let walked = -Infinity;
    for (const { at, n } of seriesTimes(
      row.dueAt,
      row.repeat,
      row.timeZone ?? "UTC",
      { until: row.repeatUntil, count: row.repeatCount },
    )) {
      if (at >= to) break;
      walked = at.getTime();
      const change = byTime.get(at.getTime());
      if (change?.deletedAt) continue;
      const shown = change?.dueAt ?? at;
      if (!inRange(shown)) continue;
      out.push({
        at: shown,
        row: { ...occurrenceRow(row, at, n, change), progress },
      });
    }
    // Times from after the range moved into it.
    for (const change of own) {
      if (change.occursAt.getTime() <= walked || change.deletedAt) continue;
      if (!change.dueAt || !inRange(change.dueAt)) continue;
      if (row.repeatUntil && change.occursAt > row.repeatUntil) continue;
      out.push({
        at: change.dueAt,
        row: {
          ...occurrenceRow(row, change.occursAt, null, change),
          progress,
        },
      });
    }
    if (out.length > CALENDAR_MAX) break;
  }
  out.sort(
    (a, b) =>
      a.at.getTime() - b.at.getTime() || a.row.id.localeCompare(b.row.id),
  );
  const items = out.slice(0, CALENDAR_MAX).map((item) => item.row);
  const seriesOf = (row: ReminderRow) => row.seriesId ?? row.id;
  const tagged = await categoriesOf(userId, "reminder", items.map(seriesOf));
  return {
    items: items.map((row) => ({
      ...row,
      categories: tagged.get(seriesOf(row)) ?? [],
    })),
    more: out.length > CALENDAR_MAX,
  };
}

/** Times the schedule of a reminder lists ahead at first. */
const SCHEDULE_TAKE = 24;

/**
 * The real times of a reminder, by the same walk Reminders uses: the open
 * ones soonest first (a series' last missed time, moved times at their new
 * time, deleted ones left out), up to `take`, and the completed ones, newest
 * first. A one-off gives itself. null when the user has no such reminder in
 * `space`.
 */
export async function reminderSchedule(
  userId: string,
  space: Space,
  ref: string,
  take = SCHEDULE_TAKE,
) {
  const parsed = parseReminderRef(ref);
  if (!parsed) return null;
  const [row] = await db
    .select(columns)
    .from(reminder)
    .where(and(owned(userId, parsed.id), remindersIn(userId, space)))
    .limit(1);
  if (!row) return null;
  let upcoming: ReminderRow[];
  let completed: ReminderRow[];
  let more = false;
  if (isSeries(row)) {
    const changes = await changesOf(row.id);
    const times = expandSeries(row, changes, new Date(), take + 1).sort(
      (a, b) => a.at.getTime() - b.at.getTime(),
    );
    more = times.length > take;
    upcoming = times.slice(0, take).map((item) => item.row);
    completed = changes
      .filter((change) => change.completedAt && !change.deletedAt)
      .sort(
        (a, b) =>
          (b.completedAt?.getTime() ?? 0) - (a.completedAt?.getTime() ?? 0),
      )
      .map((change) => occurrenceRow(row, change.occursAt, null, change));
  } else {
    const one = toRow(row);
    upcoming = one.completedAt ? [] : [one];
    completed = one.completedAt ? [one] : [];
  }
  const categories =
    (await categoriesOf(userId, "reminder", [row.id])).get(row.id) ?? [];
  const withCategories = (item: ReminderRow) => ({ ...item, categories });
  return {
    id: row.id,
    title: row.title,
    upcoming: upcoming.map(withCategories),
    completed: completed.map(withCategories),
    more,
  };
}

/**
 * The times of open reminders in `space` that are due before `before`,
 * overdue ones included, for the Reminders badge. A series gives its last
 * missed time and each one ahead. The browser counts the ones that fall
 * before the end of its own today, since only it knows the time zone.
 */
export async function dueReminderTimes(
  userId: string,
  space: Space,
  before: Date,
) {
  const now = new Date();
  const rows = await db
    .select(columns)
    .from(reminder)
    .where(
      and(
        remindersIn(userId, space),
        isNull(reminder.deletedAt),
        isNull(reminder.completedAt),
        isNotNull(reminder.dueAt),
      ),
    );
  const seriesIds = rows.filter(isSeries).map((row) => row.id);
  const changes = seriesIds.length
    ? await db
        .select()
        .from(reminderOccurrence)
        .where(inArray(reminderOccurrence.reminderId, seriesIds))
    : [];
  const times: string[] = [];
  for (const row of rows) {
    if (isSeries(row)) {
      // Never more than a day's worth of times ahead is wanted.
      const own = changes.filter((c) => c.reminderId === row.id);
      for (const { at } of expandSeries(row, own, now, 48)) {
        if (at < before) times.push(at.toISOString());
      }
    } else if (row.dueAt && row.dueAt < before) {
      times.push(row.dueAt.toISOString());
    }
  }
  return times;
}

/**
 * Points a series' alert at its next time after `after` that still notifies
 * (not checked off, deleted, moved or silenced on its own), or clears it
 * once the series is over. Moved times keep their own alert.
 */
export async function armSeries(id: string, after = new Date()) {
  const [row] = await db
    .select()
    .from(reminder)
    .where(and(eq(reminder.id, id), isNull(reminder.deletedAt)))
    .limit(1);
  if (!row || !isSeries(row)) return;
  let next: Date | null = null;
  if (row.remind && !row.completedAt) {
    const changes = await db
      .select()
      .from(reminderOccurrence)
      .where(
        and(
          eq(reminderOccurrence.reminderId, id),
          gt(reminderOccurrence.occursAt, after),
        ),
      );
    const skip = new Set(
      changes
        .filter(
          (c) => c.dueAt || c.deletedAt || c.completedAt || c.remind === false,
        )
        .map((c) => c.occursAt.getTime()),
    );
    for (const { at } of seriesTimes(
      row.dueAt,
      row.repeat,
      row.timeZone ?? "UTC",
      {
        until: row.repeatUntil,
        count: row.repeatCount,
      },
    )) {
      if (at <= after || skip.has(at.getTime())) continue;
      next = at;
      break;
    }
  }
  await db
    .update(reminder)
    .set({ remindAt: next, notifiedAt: null })
    .where(eq(reminder.id, id));
}

/**
 * Adds a reminder; returns its id and time (a repeat can move the first
 * time onto a day it allows). A repeat ends six months on unless
 * `repeatEnd` says otherwise. Note and doc links are stored as given:
 * ids from Notes plus a cached title (display only, refreshed elsewhere).
 * Shared by the Reminders actions and the assistant.
 */
export async function addReminder(
  userId: string,
  /** The space it goes in; null for Personal. */
  space: { id: string } | null,
  input: {
    title: string;
    notes?: string;
    dueAt: Date | null;
    /** Notify at `dueAt` (each time, for a series). Ignored without a time. */
    remind: boolean;
    noteId?: string | null;
    /** The note's title as the caller knows it; display only. */
    noteTitle?: string | null;
    docId?: string | null;
    /** The doc's title as the caller knows it; display only. */
    docTitle?: string | null;
    /** `icon:<name>` or an emoji; see `isAvatar`. */
    avatar?: string | null;
    /** `#rrggbb`. */
    avatarColor?: string | null;
    /** Needs `dueAt`; the first time moves onto a day the rule allows. */
    repeat?: Repeat | null;
    repeatEnd?: RepeatEnd | null;
    /** The user's IANA zone, which the repeat keeps its days in. */
    timeZone?: string;
    /** Ids of the user's categories to put it in. */
    categoryIds?: string[];
  },
) {
  const { title, remind, noteId, docId, avatar, avatarColor } = input;
  const repeat = input.dueAt ? (input.repeat ?? null) : null;
  const timeZone = input.timeZone ?? "UTC";
  const dueAt =
    input.dueAt && repeat
      ? firstOccurrence(input.dueAt, repeat, timeZone, new Date())
      : input.dueAt;
  const [created] = await db
    .insert(reminder)
    .values({
      userId,
      organizationId: space?.id ?? null,
      title,
      notes: input.notes ?? "",
      noteId: noteId ?? null,
      noteTitle: noteId ? (input.noteTitle ?? null) : null,
      docId: docId ?? null,
      docTitle: docId ? (input.docTitle ?? null) : null,
      avatar: avatar ?? null,
      avatarColor: avatarColor ?? null,
      dueAt,
      remindAt: !repeat && dueAt && remind ? dueAt : null,
      remind,
      repeat,
      timeZone: repeat ? timeZone : null,
      ...(repeat && dueAt
        ? endColumns(input.repeatEnd ?? defaultEndFor(repeat, dueAt, timeZone))
        : {}),
    })
    .returning({ id: reminder.id });
  if (repeat) await armSeries(created.id);
  if (input.timeZone) await updateTimeZone(userId, input.timeZone);
  if (input.categoryIds?.length) {
    await changeItemCategories(userId, "reminder", created.id, {
      add: input.categoryIds,
    });
  }
  return { id: created.id, dueAt };
}

function owned(userId: string, id: string) {
  return and(
    eq(reminder.id, id),
    eq(reminder.userId, userId),
    isNull(reminder.deletedAt),
  );
}

/**
 * The reminder a row key points at and, for one time of a series, that time
 * and its number. null when there is no such reminder or the series never
 * has that time. With a `space` (null is Personal) only a reminder in it
 * counts: the assistant and MCP stay in theirs. Without one any of the user's
 * do, for a notification, which can come from a space that isn't open.
 */
async function resolve(userId: string, ref: string, space?: Space) {
  const parsed = parseReminderRef(ref);
  if (!parsed) return null;
  const [row] = await db
    .select()
    .from(reminder)
    .where(
      and(
        owned(userId, parsed.id),
        space === undefined ? undefined : remindersIn(userId, space),
      ),
    )
    .limit(1);
  if (!row) return null;
  if (!parsed.occursAt) {
    return { row, occursAt: null, n: null, orphan: false };
  }
  if (!isSeries(row)) return null;
  const wanted = parsed.occursAt.getTime();
  for (const { at, n } of seriesTimes(
    row.dueAt,
    row.repeat,
    row.timeZone ?? "UTC",
    {
      until: row.repeatUntil,
      count: row.repeatCount,
    },
  )) {
    if (at.getTime() === wanted) return { row, occursAt: at, n, orphan: false };
    if (at.getTime() > wanted) break;
  }
  // A time the rule no longer gives (the schedule changed after it was
  // checked off) still has its record; it can be opened, undone or deleted
  // on its own.
  const [kept] = await db
    .select({ occursAt: reminderOccurrence.occursAt })
    .from(reminderOccurrence)
    .where(
      and(
        eq(reminderOccurrence.reminderId, row.id),
        eq(reminderOccurrence.occursAt, parsed.occursAt),
      ),
    )
    .limit(1);
  return kept ? { row, occursAt: kept.occursAt, n: null, orphan: true } : null;
}

type Row = typeof reminder.$inferSelect;

async function changesOf(id: string) {
  return db
    .select()
    .from(reminderOccurrence)
    .where(eq(reminderOccurrence.reminderId, id));
}

/** Saves what one time of a series changes, creating its record if needed. */
async function setOccurrence(
  row: Row,
  occursAt: Date,
  set: Partial<
    Pick<
      Occurrence,
      | "title"
      | "notes"
      | "dueAt"
      | "remind"
      | "remindAt"
      | "notifiedAt"
      | "completedAt"
      | "deletedAt"
    >
  >,
) {
  await db
    .insert(reminderOccurrence)
    .values({ reminderId: row.id, userId: row.userId, occursAt, ...set })
    .onConflictDoUpdate({
      target: [reminderOccurrence.reminderId, reminderOccurrence.occursAt],
      set,
    });
}

/** The series' next open time (the last missed one, else the next). */
async function nextOpenTime(row: Row & { repeat: Repeat; dueAt: Date }) {
  const [first] = expandSeries(
    { ...row, seriesRemind: row.remind },
    await changesOf(row.id),
    new Date(),
    1,
  ).sort((a, b) => a.at.getTime() - b.at.getTime());
  return first?.row.occursAt ? new Date(first.row.occursAt) : null;
}

/**
 * Edits a reminder; undefined leaves a field as it is. For one time of a
 * series, `scope` picks what changes, like Outlook: "this" changes only that
 * time (title, notes, time, notification), "following" splits the series
 * there into a new one with the changes, "all" changes the series (a new
 * time moves every time by as much). A new time (or turning the alert on)
 * arms it again. Returns its title, whether it will notify, its rule and
 * the key of the row that now shows the change, or null when the user has no
 * such reminder.
 */
export async function editReminder(
  userId: string,
  ref: string,
  changes: {
    title?: string;
    notes?: string;
    dueAt?: Date | null;
    remind?: boolean;
    avatar?: string | null;
    avatarColor?: string | null;
    /** null makes it a one-off. Dropped when it has no date. */
    repeat?: Repeat | null;
    repeatEnd?: RepeatEnd;
    /** The user's zone, saved with a new repeat. */
    timeZone?: string;
  },
  scope: SeriesScope = "this",
  /** Only touch a reminder in this space; see `resolve`. */
  space?: Space,
): Promise<{
  id: string;
  title: string;
  notifies: boolean;
  repeat: Repeat | null;
} | null> {
  const hit = await resolve(userId, ref, space);
  if (!hit) return null;
  if (changes.timeZone) await updateTimeZone(userId, changes.timeZone);
  const { row, occursAt, n } = hit;
  const { title, notes, avatar, avatarColor } = changes;
  const fields = {
    ...(title !== undefined ? { title } : {}),
    ...(notes !== undefined ? { notes } : {}),
    ...(avatar !== undefined ? { avatar } : {}),
    ...(avatarColor !== undefined ? { avatarColor } : {}),
  };

  if (!isSeries(row)) {
    const due = changes.dueAt === undefined ? row.dueAt : changes.dueAt;
    const repeat = due
      ? changes.repeat === undefined
        ? row.repeat
        : changes.repeat
      : null;
    const alert =
      changes.remind ?? (row.dueAt ? row.remindAt !== null : row.remind);
    if (due && repeat) {
      // Becomes a series starting at its time.
      const timeZone = changes.timeZone ?? "UTC";
      const start = firstOccurrence(due, repeat, timeZone, new Date());
      await db
        .update(reminder)
        .set({
          ...fields,
          dueAt: start,
          repeat,
          timeZone,
          remind: alert,
          remindAt: null,
          notifiedAt: null,
          ...endColumns(
            changes.repeatEnd ?? defaultEndFor(repeat, start, timeZone),
          ),
        })
        .where(eq(reminder.id, row.id));
      await armSeries(row.id);
      return { id: row.id, title: title ?? row.title, notifies: alert, repeat };
    }
    const remindAt = due && alert ? due : null;
    const rearm = remindAt?.getTime() !== row.remindAt?.getTime();
    await db
      .update(reminder)
      .set({
        ...fields,
        dueAt: due,
        remind: alert,
        remindAt,
        ...(rearm ? { notifiedAt: null } : {}),
      })
      .where(eq(reminder.id, row.id));
    return {
      id: row.id,
      title: title ?? row.title,
      notifies: remindAt !== null,
      repeat: null,
    };
  }

  // A time the series no longer gives can only change on its own.
  let reach: SeriesScope = hit.orphan ? "this" : occursAt ? scope : "all";
  if (reach === "following" && n === 1) reach = "all";

  if (reach === "this" && occursAt) {
    const [current] = await db
      .select()
      .from(reminderOccurrence)
      .where(
        and(
          eq(reminderOccurrence.reminderId, row.id),
          eq(reminderOccurrence.occursAt, occursAt),
        ),
      )
      .limit(1);
    const moved =
      changes.dueAt === undefined || changes.dueAt === null
        ? (current?.dueAt ?? null)
        : changes.dueAt.getTime() === occursAt.getTime()
          ? null
          : changes.dueAt;
    const remind = changes.remind ?? current?.remind ?? null;
    const alert = remind ?? row.remind;
    const remindAt = moved && alert ? moved : null;
    await setOccurrence(row, occursAt, {
      ...(title !== undefined
        ? { title: title === row.title ? null : title }
        : {}),
      ...(notes !== undefined
        ? { notes: notes === row.notes ? null : notes }
        : {}),
      dueAt: moved,
      remind: remind === row.remind ? null : remind,
      remindAt,
      ...(remindAt?.getTime() !== current?.remindAt?.getTime()
        ? { notifiedAt: null }
        : {}),
    });
    await armSeries(row.id);
    return {
      id: occurrenceRef(row.id, occursAt),
      title: title ?? current?.title ?? row.title,
      notifies: alert,
      repeat: row.repeat,
    };
  }

  const timeZone = changes.timeZone ?? row.timeZone ?? "UTC";
  const repeat =
    changes.dueAt === null
      ? null
      : changes.repeat === undefined
        ? row.repeat
        : changes.repeat;
  const alert = changes.remind ?? row.remind;

  if (reach === "following" && occursAt && n !== null) {
    // End this series just before, and start a new one there.
    const left =
      row.repeatCount !== null ? Math.max(row.repeatCount - (n - 1), 1) : null;
    await db
      .update(reminder)
      .set({ repeatUntil: new Date(occursAt.getTime() - 1), repeatCount: null })
      .where(eq(reminder.id, row.id));
    await db
      .delete(reminderOccurrence)
      .where(
        and(
          eq(reminderOccurrence.reminderId, row.id),
          gte(reminderOccurrence.occursAt, occursAt),
          isNull(reminderOccurrence.completedAt),
        ),
      );
    await armSeries(row.id);
    const space = row.organizationId ? { id: row.organizationId } : null;
    const created = await addReminder(userId, space, {
      title: title ?? row.title,
      notes: notes ?? row.notes,
      dueAt: changes.dueAt === undefined ? occursAt : changes.dueAt,
      remind: alert,
      noteId: row.noteId,
      noteTitle: row.noteTitle,
      docId: row.docId,
      docTitle: row.docTitle,
      avatar: avatar === undefined ? row.avatar : avatar,
      avatarColor: avatarColor === undefined ? row.avatarColor : avatarColor,
      repeat,
      repeatEnd:
        changes.repeatEnd ??
        (left !== null ? { kind: "count", count: left } : endOf(row)),
      timeZone,
    });
    await copyReminderCategories(userId, row.id, created.id);
    return {
      id: created.id,
      title: title ?? row.title,
      notifies: alert && created.dueAt !== null,
      repeat,
    };
  }

  // The whole series.
  if (!repeat) {
    // Becomes a one-off at this time (or the series' first).
    const due =
      changes.dueAt === null ? null : (changes.dueAt ?? occursAt ?? row.dueAt);
    await db
      .delete(reminderOccurrence)
      .where(eq(reminderOccurrence.reminderId, row.id));
    await db
      .update(reminder)
      .set({
        ...fields,
        dueAt: due,
        repeat: null,
        timeZone: null,
        repeatUntil: null,
        repeatCount: null,
        remind: alert,
        remindAt: due && alert ? due : null,
        notifiedAt: null,
      })
      .where(eq(reminder.id, row.id));
    return {
      id: row.id,
      title: title ?? row.title,
      notifies: Boolean(due && alert),
      repeat: null,
    };
  }
  // A new time for this one moves the start by as much.
  let start =
    changes.dueAt && occursAt
      ? new Date(
          row.dueAt.getTime() + changes.dueAt.getTime() - occursAt.getTime(),
        )
      : (changes.dueAt ?? row.dueAt);
  const reshaped =
    start.getTime() !== row.dueAt.getTime() ||
    JSON.stringify(repeat) !== JSON.stringify(row.repeat) ||
    timeZone !== row.timeZone;
  if (reshaped) {
    // Onto a day the rule allows, without moving a started series ahead.
    start = firstOccurrence(
      start,
      repeat,
      timeZone,
      new Date(start.getTime() - 1),
    );
    // The times changed, so what was changed per time no longer lines up.
    await db
      .delete(reminderOccurrence)
      .where(
        and(
          eq(reminderOccurrence.reminderId, row.id),
          isNull(reminderOccurrence.completedAt),
        ),
      );
  }
  await db
    .update(reminder)
    .set({
      ...fields,
      dueAt: start,
      repeat,
      timeZone,
      remind: alert,
      // A spaced series stops by itself, so it never keeps an old end.
      ...(changes.repeatEnd
        ? endColumns(changes.repeatEnd)
        : repeat.kind === "spaced"
          ? endColumns({ kind: "never" })
          : {}),
    })
    .where(eq(reminder.id, row.id));
  await armSeries(row.id);
  return {
    id: occursAt && !reshaped ? occurrenceRef(row.id, occursAt) : row.id,
    title: title ?? row.title,
    notifies: alert,
    repeat,
  };
}

/**
 * Plans a revision's open reviews after `from` (just checked off, or back
 * on) from when the latest done one before each was really done: revise a day late and
 * each later review moves a day too, keeping its time of day. With none
 * done, or done on its day, they go back to the rule's times. Later reviews
 * moved by hand are planned over; done and deleted ones stay.
 */
async function replanReviews(
  row: Row & { repeat: Repeat; dueAt: Date },
  from: Date,
) {
  const zone = row.timeZone ?? "UTC";
  const changes = new Map(
    (await changesOf(row.id)).map((c) => [c.occursAt.getTime(), c]),
  );
  let shift = 0;
  for (const { at } of seriesTimes(row.dueAt, row.repeat, zone, {
    until: row.repeatUntil,
    count: row.repeatCount,
  })) {
    const change = changes.get(at.getTime());
    if (change?.deletedAt) continue;
    // Every done review is an anchor, later ones too: each plans the open
    // ones after it from when it was really done.
    if (change?.completedAt) {
      shift = differenceInCalendarDays(
        new TZDate(change.completedAt.getTime(), zone),
        new TZDate(at.getTime(), zone),
      );
      continue;
    }
    if (at <= from) continue;
    const moved = shift
      ? new Date(addDays(new TZDate(at.getTime(), zone), shift).getTime())
      : null;
    if ((change?.dueAt?.getTime() ?? null) === (moved?.getTime() ?? null)) {
      continue;
    }
    const alert = change?.remind ?? row.remind;
    await setOccurrence(row, at, {
      dueAt: moved,
      remindAt: moved && alert ? moved : null,
      notifiedAt: null,
    });
  }
}

/**
 * Checks a reminder off, or back on. For a series that is one time of it:
 * the one in `ref`, or else its next open one. Returns its title and the
 * key of the row checked off, or null when there is no such reminder.
 */
export async function markReminderDone(
  userId: string,
  ref: string,
  done: boolean,
  /** Only touch a reminder in this space; see `resolve`. */
  space?: Space,
): Promise<{ id: string; title: string } | null> {
  const hit = await resolve(userId, ref, space);
  if (!hit) return null;
  const { row } = hit;
  if (isSeries(row)) {
    const occursAt = hit.occursAt ?? (await nextOpenTime(row));
    if (!occursAt) return null;
    await setOccurrence(row, occursAt, {
      completedAt: done ? new Date() : null,
    });
    if (
      row.repeat.kind === "spaced" &&
      (await getReminderSettings(userId)).reviewFromDone
    ) {
      await replanReviews(row, occursAt);
    }
    await armSeries(row.id);
    return { id: occurrenceRef(row.id, occursAt), title: row.title };
  }
  await db
    .update(reminder)
    .set({ completedAt: done ? new Date() : null })
    .where(eq(reminder.id, row.id));
  return { id: row.id, title: row.title };
}

/** How far ahead a snooze may go. */
const SNOOZE_MAX_MS = 366 * 24 * 60 * 60 * 1000;

/**
 * A time a snooze may move to: from now (a minute of slack for the
 * browser's clock) to a year on.
 */
export function isSnoozeTime(until: Date, now = new Date()) {
  const ms = until.getTime() - now.getTime();
  return ms > -60_000 && ms <= SNOOZE_MAX_MS;
}

/** What the snooze sheet shows for a row key from a notification. */
export type SnoozeTarget = {
  id: string;
  title: string;
  dueAt: string | null;
  noteId: string | null;
  docId: string | null;
};

/**
 * The reminder (one time of a series) a notification's tap opens the snooze
 * sheet for; null once it's gone or checked off.
 */
export async function snoozeTarget(
  userId: string,
  ref: string,
): Promise<SnoozeTarget | null> {
  const hit = await resolve(userId, ref);
  if (!hit || hit.orphan || hit.row.completedAt) return null;
  const { row, occursAt } = hit;
  let title = row.title;
  let dueAt = row.dueAt;
  if (isSeries(row)) {
    if (!occursAt) return null;
    const [change] = await db
      .select()
      .from(reminderOccurrence)
      .where(
        and(
          eq(reminderOccurrence.reminderId, row.id),
          eq(reminderOccurrence.occursAt, occursAt),
        ),
      )
      .limit(1);
    if (change?.deletedAt || change?.completedAt) return null;
    title = change?.title ?? row.title;
    dueAt = change?.dueAt ?? occursAt;
  }
  return {
    id: ref,
    title,
    dueAt: dueAt?.toISOString() ?? null,
    noteId: row.noteId,
    docId: row.docId,
  };
}

/** Puts one time of a series (or a one-off) off until `until`. */
export async function snoozeReminder(userId: string, ref: string, until: Date) {
  const hit = await resolve(userId, ref);
  if (!hit) return null;
  if (isSeries(hit.row) && hit.occursAt) {
    await setOccurrence(hit.row, hit.occursAt, {
      dueAt: until,
      remind: true,
      remindAt: until,
      notifiedAt: null,
    });
    await armSeries(hit.row.id);
  } else if (!isSeries(hit.row)) {
    await db
      .update(reminder)
      .set({ dueAt: until, remindAt: until, notifiedAt: null })
      .where(eq(reminder.id, hit.row.id));
  } else return null;
  return { title: hit.row.title };
}

/** What `restoreReminder` takes to undo a delete. */
export type ReminderUndo =
  | { kind: "row"; id: string }
  | { kind: "occurrence"; id: string; occursAt: string }
  | { kind: "end"; id: string; until: string | null; count: number | null };

/**
 * Deletes a reminder (restorable). For one time of a series, `scope` picks
 * that time, it and every later one (the series ends just before), or the
 * whole series. Returns its title and how to undo it, or null.
 */
export async function removeReminder(
  userId: string,
  ref: string,
  scope: SeriesScope = "all",
  /** Only touch a reminder in this space; see `resolve`. */
  space?: Space,
): Promise<{ title: string; undo: ReminderUndo } | null> {
  const hit = await resolve(userId, ref, space);
  if (!hit) return null;
  const { row, occursAt, n } = hit;
  if (hit.orphan) scope = "this";
  if (
    !isSeries(row) ||
    !occursAt ||
    scope === "all" ||
    (scope === "following" && n === 1)
  ) {
    await db
      .update(reminder)
      .set({ deletedAt: new Date() })
      .where(eq(reminder.id, row.id));
    return { title: row.title, undo: { kind: "row", id: row.id } };
  }
  if (scope === "this") {
    await setOccurrence(row, occursAt, { deletedAt: new Date() });
    await armSeries(row.id);
    return {
      title: row.title,
      undo: {
        kind: "occurrence",
        id: row.id,
        occursAt: occursAt.toISOString(),
      },
    };
  }
  await db
    .update(reminder)
    .set({ repeatUntil: new Date(occursAt.getTime() - 1), repeatCount: null })
    .where(eq(reminder.id, row.id));
  await armSeries(row.id);
  return {
    title: row.title,
    undo: {
      kind: "end",
      id: row.id,
      until: row.repeatUntil?.toISOString() ?? null,
      count: row.repeatCount,
    },
  };
}

/** Undoes `removeReminder`. */
export async function restoreReminder(userId: string, undo: ReminderUndo) {
  const mine = and(eq(reminder.id, undo.id), eq(reminder.userId, userId));
  // Only the owner's own reminder; anything else is left alone, alert too.
  const [own] = await db
    .select({ id: reminder.id })
    .from(reminder)
    .where(mine)
    .limit(1);
  if (!own) return;
  if (undo.kind === "row") {
    await db.update(reminder).set({ deletedAt: null }).where(mine);
  } else if (undo.kind === "occurrence") {
    await db
      .update(reminderOccurrence)
      .set({ deletedAt: null })
      .where(
        and(
          eq(reminderOccurrence.reminderId, undo.id),
          eq(reminderOccurrence.userId, userId),
          eq(reminderOccurrence.occursAt, new Date(undo.occursAt)),
        ),
      );
  } else {
    await db
      .update(reminder)
      .set({
        repeatUntil: undo.until ? new Date(undo.until) : null,
        repeatCount: undo.count,
      })
      .where(mine);
  }
  await armSeries(undo.id);
}
