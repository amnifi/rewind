import { and, asc, desc, eq, gte, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { cycleDayLog, cyclePeriod, cycleSettings, user } from "@/db/schema";
import { buildCycleInsights, insightsFrom } from "@/lib/cycle-insights";
import { notifyCycleEvent } from "@/lib/cycle-notify";
import {
  addDays,
  buildCycleMonth,
  buildCycleOverview,
  isIsoDate,
  isIsoMonth,
  periodEnd,
  predictCycle,
} from "@/lib/cycle-predict";
import { toCyclePerson } from "@/lib/cycle-shares";
import {
  CYCLE_LIMITS,
  type CycleDayLog,
  type CycleInsights,
  type CycleInsightsRange,
  type CycleMonth,
  type CycleOverview,
  type CyclePeriod,
  type CyclePerson,
  type CycleResult,
  type CycleSettings,
  FLOW_LEVELS,
  type FlowLevel,
  type IsoDate,
  type IsoMonth,
  MOODS,
  type Mood,
  SYMPTOMS,
  type Symptom,
} from "@/lib/cycle-types";
import { resolveTimeZone } from "@/lib/time-zone";

/**
 * The Cycle module's shared server functions, used by the server actions and
 * the assistant tools alike. Cycle data is health data: every function takes
 * the `userId` first and reads and writes only that user's rows (never an
 * organization's). Expected failures come back as `{ error }`, never thrown.
 */

type PeriodRow = typeof cyclePeriod.$inferSelect;
type LogRow = typeof cycleDayLog.$inferSelect;

type PersonRow = typeof user.$inferSelect;

/** The last writer when that was not the owner (a left join leaves it null). */
const toUpdatedBy = (
  by: Pick<PersonRow, "id" | "name" | "email" | "image"> | null,
): CyclePerson | null => (by?.id ? toCyclePerson(by) : null);

const toPeriod = (
  row: PeriodRow,
  by: Parameters<typeof toUpdatedBy>[0] = null,
): CyclePeriod => ({
  id: row.id,
  updatedBy: toUpdatedBy(by),
  startDate: row.startDate,
  endDate: row.endDate,
  notes: row.notes,
});

const toLog = (
  row: LogRow,
  by: Parameters<typeof toUpdatedBy>[0] = null,
): CycleDayLog => ({
  date: row.date,
  updatedBy: toUpdatedBy(by),
  flow: row.flow,
  symptoms: row.symptoms,
  mood: row.mood,
  notes: row.notes,
});

const personColumns = {
  id: user.id,
  name: user.name,
  email: user.email,
  image: user.image,
};

/** `updated_by` for a write: the actor when it is someone other than the owner. */
const writer = (userId: string, opts?: WriteOpts): string | null =>
  opts?.actorId && opts.actorId !== userId ? opts.actorId : null;

/** Who a write by `actorId` is recorded as (null for the owner). */
async function updatedByPerson(id: string | null) {
  if (!id) return null;
  const [by] = await db
    .select(personColumns)
    .from(user)
    .where(eq(user.id, id))
    .limit(1);
  return by ?? null;
}

/** Extra context for writes: who is acting, when not the owner themselves. */
export type WriteOpts = { actorId?: string };

/** Today's calendar day in the user's own time zone (UTC when unknown). */
export async function cycleToday(userId: string): Promise<IsoDate> {
  const [row] = await db
    .select({ timeZone: user.timeZone })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  const timeZone = resolveTimeZone(row?.timeZone ?? null);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const part = (type: string) =>
    parts.find((p) => p.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/** The user's typical lengths, or the defaults when they set none. */
export async function getCycleSettings(userId: string): Promise<CycleSettings> {
  const [row] = await db
    .select()
    .from(cycleSettings)
    .where(eq(cycleSettings.userId, userId))
    .limit(1);
  return {
    moodCheckInsEnabled: row?.moodCheckInsEnabled ?? true,
    periodCheckInsEnabled: row?.periodCheckInsEnabled ?? true,
    cycleLength: row?.cycleLength ?? CYCLE_LIMITS.cycleLength.default,
    periodLength: row?.periodLength ?? CYCLE_LIMITS.periodLength.default,
    lutealLength: row?.lutealLength ?? CYCLE_LIMITS.lutealLength.default,
  };
}

const SETTING_LABELS = {
  cycleLength: "Cycle length",
  periodLength: "Period length",
  lutealLength: "Luteal phase length",
} as const;

/** Updates only the supplied settings, including on concurrent partial saves. */
export async function saveCycleSettings(
  userId: string,
  settings: Partial<CycleSettings>,
): Promise<CycleResult<{ settings: CycleSettings }>> {
  const current = await getCycleSettings(userId);
  const patch: Partial<CycleSettings> = {};
  for (const key of ["moodCheckInsEnabled", "periodCheckInsEnabled"] as const) {
    if (settings[key] === undefined) continue;
    if (typeof settings[key] !== "boolean") {
      return { error: "Choose whether to receive cycle check-ins." };
    }
    patch[key] = settings[key];
  }
  for (const key of Object.keys(
    SETTING_LABELS,
  ) as (keyof typeof SETTING_LABELS)[]) {
    const value = settings[key];
    if (value === undefined) continue;
    const { min, max } = CYCLE_LIMITS[key];
    if (!Number.isInteger(value) || value < min || value > max) {
      return {
        error: `${SETTING_LABELS[key]} must be a whole number from ${min} to ${max} days.`,
      };
    }
    patch[key] = value;
  }
  if (!Object.keys(patch).length) return { ok: true, settings: current };
  const [saved] = await db
    .insert(cycleSettings)
    .values({ userId, ...current, ...patch })
    .onConflictDoUpdate({ target: cycleSettings.userId, set: patch })
    .returning();
  const {
    cycleLength,
    periodLength,
    lutealLength,
    moodCheckInsEnabled,
    periodCheckInsEnabled,
  } = saved;
  return {
    ok: true,
    settings: {
      cycleLength,
      periodLength,
      lutealLength,
      moodCheckInsEnabled,
      periodCheckInsEnabled,
    },
  };
}

/** The user's periods, newest first. */
export async function listPeriods(
  userId: string,
  opts?: { limit?: number },
): Promise<CyclePeriod[]> {
  const query = db
    .select({ row: cyclePeriod, by: personColumns })
    .from(cyclePeriod)
    .leftJoin(user, eq(cyclePeriod.updatedBy, user.id))
    .where(eq(cyclePeriod.userId, userId))
    .orderBy(desc(cyclePeriod.startDate));
  const limit = opts?.limit;
  const rows =
    limit !== undefined && Number.isInteger(limit) && limit > 0
      ? await query.limit(limit)
      : await query;
  return rows.map((r) => toPeriod(r.row, r.by));
}

function checkNotes(notes: unknown): string | null {
  if (typeof notes !== "string") return "Notes must be text.";
  if (notes.length > CYCLE_LIMITS.notesMax) {
    return `Notes can be at most ${CYCLE_LIMITS.notesMax} characters.`;
  }
  return null;
}

const describe = (p: Pick<CyclePeriod, "startDate" | "endDate">) =>
  p.endDate ? `${p.startDate} to ${p.endDate}` : `${p.startDate} (still going)`;

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** What a locked period write gives back: the row, or why it didn't happen. */
type LockedWrite = { error: string } | { row: typeof cyclePeriod.$inferSelect };

/** Checks one period's dates and notes on their own. */
async function checkPeriodFields(
  userId: string,
  candidate: Omit<CyclePeriod, "id">,
): Promise<string | null> {
  const { startDate, endDate } = candidate;
  if (!isIsoDate(startDate)) return "The start date isn't a real day.";
  if (endDate !== null && !isIsoDate(endDate)) {
    return "The end date isn't a real day.";
  }
  const today = await cycleToday(userId);
  if (startDate > today) return "The start date can't be in the future.";
  if (endDate !== null && endDate > today) {
    return "The end date can't be in the future.";
  }
  if (endDate !== null && endDate < startDate) {
    return "The end date can't be before the start date.";
  }
  return checkNotes(candidate.notes);
}

/**
 * Checks that a period clashes with no other of the owner's. Reads through
 * `tx`, inside `lockedPeriods`, so no other write can slip in between.
 */
async function checkOverlap(
  tx: Tx,
  userId: string,
  candidate: Omit<CyclePeriod, "id">,
  periodLength: number,
  ignoreId?: string,
): Promise<string | null> {
  const spanEnd = periodEnd({ id: "", ...candidate }, periodLength);
  const others = await tx
    .select({
      id: cyclePeriod.id,
      startDate: cyclePeriod.startDate,
      endDate: cyclePeriod.endDate,
    })
    .from(cyclePeriod)
    .where(eq(cyclePeriod.userId, userId));
  for (const other of others) {
    if (other.id === ignoreId) continue;
    const otherEnd = periodEnd({ ...other, notes: "" }, periodLength);
    if (candidate.startDate <= otherEnd && other.startDate <= spanEnd) {
      return `That overlaps your period from ${describe(other)}.`;
    }
  }
  return null;
}

/**
 * Runs a period write in a transaction holding a lock on the owner's periods,
 * so two writes at once (a double tap, or the owner and someone they share
 * with) can't both pass the overlap check. The lock ends with the
 * transaction.
 */
function lockedPeriods(
  userId: string,
  write: (tx: Tx) => Promise<LockedWrite>,
): Promise<LockedWrite> {
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`cycle-period:${userId}`}))`,
    );
    return write(tx);
  });
}

/**
 * Tells the people a cycle is shared with, after a write went through. Not
 * awaited by callers: the write has already succeeded, so it must neither slow
 * nor fail it. `notifyCycleEvent` catches its own errors; `cycleToday` is
 * guarded here.
 */
function announce(
  userId: string,
  event: "started" | "ended" | "logged",
  period: CyclePeriod,
  opts?: WriteOpts,
) {
  void (async () => {
    try {
      await notifyCycleEvent({
        event,
        ownerId: userId,
        actorId: opts?.actorId ?? userId,
        period,
        today: await cycleToday(userId),
      });
    } catch (error) {
      console.error("[cycles] could not announce a period", error);
    }
  })();
}

/** Adds a period; it may not overlap another. */
export async function addPeriod(
  userId: string,
  input: { startDate: IsoDate; endDate?: IsoDate | null; notes?: string },
  opts?: WriteOpts,
): Promise<CycleResult<{ period: CyclePeriod }>> {
  const candidate = {
    startDate: input.startDate,
    endDate: input.endDate ?? null,
    notes: input.notes?.trim() ?? "",
  };
  const fieldError = await checkPeriodFields(userId, candidate);
  if (fieldError) return { error: fieldError };
  const { periodLength } = await getCycleSettings(userId);
  const result = await lockedPeriods(userId, async (tx) => {
    const error = await checkOverlap(tx, userId, candidate, periodLength);
    if (error) return { error };
    const [row] = await tx
      .insert(cyclePeriod)
      .values({ userId, ...candidate, updatedBy: writer(userId, opts) })
      .returning();
    return { row };
  });
  if ("error" in result) return { error: result.error };
  const { row } = result;
  const period = toPeriod(row, await updatedByPerson(row.updatedBy));
  announce(userId, period.endDate ? "logged" : "started", period, opts);
  return { ok: true, period };
}

async function findPeriod(userId: string, id: string) {
  const [found] = await db
    .select({ row: cyclePeriod, by: personColumns })
    .from(cyclePeriod)
    .leftJoin(user, eq(cyclePeriod.updatedBy, user.id))
    .where(and(eq(cyclePeriod.id, id), eq(cyclePeriod.userId, userId)))
    .limit(1);
  return found ? toPeriod(found.row, found.by) : null;
}

/** Changes a period; `endDate: null` marks it as still going. */
export async function editPeriod(
  userId: string,
  id: string,
  patch: { startDate?: IsoDate; endDate?: IsoDate | null; notes?: string },
  opts?: WriteOpts,
): Promise<CycleResult<{ period: CyclePeriod }>> {
  const current = await findPeriod(userId, id);
  if (!current) return { error: "Period not found." };
  const candidate = {
    startDate: patch.startDate ?? current.startDate,
    endDate: patch.endDate === undefined ? current.endDate : patch.endDate,
    notes: patch.notes === undefined ? current.notes : patch.notes.trim(),
  };
  const fieldError = await checkPeriodFields(userId, candidate);
  if (fieldError) return { error: fieldError };
  const { periodLength } = await getCycleSettings(userId);
  const result = await lockedPeriods(userId, async (tx) => {
    const error = await checkOverlap(tx, userId, candidate, periodLength, id);
    if (error) return { error };
    const [row] = await tx
      .update(cyclePeriod)
      .set({ ...candidate, updatedBy: writer(userId, opts) })
      .where(and(eq(cyclePeriod.id, id), eq(cyclePeriod.userId, userId)))
      .returning();
    // Deleted by someone else since it was read.
    if (!row) return { error: "Period not found." };
    return { row };
  });
  if ("error" in result) return { error: result.error };
  const { row } = result;
  const period = toPeriod(row, await updatedByPerson(row.updatedBy));
  if (current.endDate === null && period.endDate !== null) {
    announce(userId, "ended", period, opts);
  }
  return { ok: true, period };
}

/** Sets the last day of a period that was still going. */
export function endPeriod(
  userId: string,
  id: string,
  endDate: IsoDate,
  opts?: WriteOpts,
): Promise<CycleResult<{ period: CyclePeriod }>> {
  return editPeriod(userId, id, { endDate }, opts);
}

/** Deletes a period and returns the removed row, so it can be put back. */
export async function removePeriod(
  userId: string,
  id: string,
  _opts?: WriteOpts,
): Promise<CycleResult<{ period: CyclePeriod }>> {
  const [row] = await db
    .delete(cyclePeriod)
    .where(and(eq(cyclePeriod.id, id), eq(cyclePeriod.userId, userId)))
    .returning();
  if (!row) return { error: "Period not found." };
  return {
    ok: true,
    period: toPeriod(row, await updatedByPerson(row.updatedBy)),
  };
}

/** Puts a removed period back under its own id (undo), after the same checks. */
export async function restorePeriod(
  userId: string,
  period: CyclePeriod,
  opts?: WriteOpts,
): Promise<CycleResult<{ period: CyclePeriod }>> {
  const candidate = {
    startDate: period.startDate,
    endDate: period.endDate,
    notes: period.notes.trim(),
  };
  const fieldError = await checkPeriodFields(userId, candidate);
  if (fieldError) return { error: fieldError };
  const { periodLength } = await getCycleSettings(userId);
  const result = await lockedPeriods(userId, async (tx) => {
    const error = await checkOverlap(tx, userId, candidate, periodLength);
    if (error) return { error };
    const [row] = await tx
      .insert(cyclePeriod)
      .values({
        id: period.id,
        userId,
        ...candidate,
        updatedBy: writer(userId, opts),
      })
      .onConflictDoNothing()
      .returning();
    if (!row) return { error: "That period is already there." };
    return { row };
  });
  if ("error" in result) return { error: result.error };
  const { row } = result;
  return {
    ok: true,
    period: toPeriod(row, await updatedByPerson(row.updatedBy)),
  };
}

/** What the user logged on `date`, or null. */
export async function getDayLog(
  userId: string,
  date: IsoDate,
): Promise<CycleDayLog | null> {
  if (!isIsoDate(date)) return null;
  const [found] = await db
    .select({ row: cycleDayLog, by: personColumns })
    .from(cycleDayLog)
    .leftJoin(user, eq(cycleDayLog.updatedBy, user.id))
    .where(and(eq(cycleDayLog.userId, userId), eq(cycleDayLog.date, date)))
    .limit(1);
  return found ? toLog(found.row, found.by) : null;
}

/** The day logs from `from` to `to`, both included, oldest first. */
export async function logsBetween(
  userId: string,
  from: IsoDate,
  to: IsoDate,
): Promise<CycleDayLog[]> {
  if (!isIsoDate(from) || !isIsoDate(to)) return [];
  const rows = await db
    .select({ row: cycleDayLog, by: personColumns })
    .from(cycleDayLog)
    .leftJoin(user, eq(cycleDayLog.updatedBy, user.id))
    .where(
      and(
        eq(cycleDayLog.userId, userId),
        gte(cycleDayLog.date, from),
        lte(cycleDayLog.date, to),
      ),
    )
    .orderBy(asc(cycleDayLog.date));
  return rows.map((r) => toLog(r.row, r.by));
}

/**
 * Logs a day: the fields in `patch` replace what was there, the others stay.
 * A day left with nothing logged has its row deleted (`log` is null). A log
 * never creates a period.
 */
export async function saveDayLog(
  userId: string,
  date: IsoDate,
  patch: Partial<Omit<CycleDayLog, "date" | "updatedBy">>,
  opts?: WriteOpts,
): Promise<CycleResult<{ log: CycleDayLog | null }>> {
  if (!isIsoDate(date)) return { error: "That isn't a real day." };
  if (date > (await cycleToday(userId))) {
    return { error: "You can't log a day that hasn't happened yet." };
  }
  if (patch.flow != null && !FLOW_LEVELS.includes(patch.flow as FlowLevel)) {
    return { error: `Flow must be one of: ${FLOW_LEVELS.join(", ")}.` };
  }
  if (patch.mood != null && !MOODS.includes(patch.mood as Mood)) {
    return { error: `Mood must be one of: ${MOODS.join(", ")}.` };
  }
  if (patch.symptoms !== undefined) {
    const bad = patch.symptoms.find((s) => !SYMPTOMS.includes(s as Symptom));
    if (bad !== undefined) {
      return {
        error: `"${bad}" isn't a symptom. Use: ${SYMPTOMS.join(", ")}.`,
      };
    }
  }
  if (patch.notes !== undefined) {
    const notesError = checkNotes(patch.notes);
    if (notesError) return { error: notesError };
  }

  const current = await getDayLog(userId, date);
  const next = {
    flow: patch.flow === undefined ? (current?.flow ?? null) : patch.flow,
    symptoms:
      patch.symptoms === undefined
        ? (current?.symptoms ?? [])
        : [...new Set(patch.symptoms)],
    mood: patch.mood === undefined ? (current?.mood ?? null) : patch.mood,
    notes:
      patch.notes === undefined ? (current?.notes ?? "") : patch.notes.trim(),
  };

  const updatedBy = writer(userId, opts);
  const empty =
    next.flow === null &&
    next.symptoms.length === 0 &&
    next.mood === null &&
    next.notes === "";
  if (empty) {
    await db
      .delete(cycleDayLog)
      .where(and(eq(cycleDayLog.userId, userId), eq(cycleDayLog.date, date)));
    return { ok: true, log: null };
  }
  const [row] = await db
    .insert(cycleDayLog)
    .values({ userId, date, ...next, updatedBy })
    .onConflictDoUpdate({
      target: [cycleDayLog.userId, cycleDayLog.date],
      set: { ...next, updatedBy },
    })
    .returning();
  return { ok: true, log: toLog(row, await updatedByPerson(row.updatedBy)) };
}

/** Everything the Cycle home shows: today, phase, prediction, history. */
export async function getCycleOverview(
  userId: string,
  viewerId?: string,
): Promise<CycleOverview> {
  const [today, settings, periods] = await Promise.all([
    cycleToday(userId),
    getCycleSettings(userId),
    listPeriods(userId),
  ]);
  const todayLog = await getDayLog(userId, today);
  if (viewerId !== userId) {
    delete settings.moodCheckInsEnabled;
    delete settings.periodCheckInsEnabled;
  }
  return buildCycleOverview(periods, settings, todayLog, today);
}

/**
 * Patterns in the user's cycle over `range` (the last N finished cycles, or
 * all): cycle and period lengths, regularity, past prediction accuracy, and
 * symptoms, mood and flow by phase. Read by the Insights tab and the tool.
 */
export async function getCycleInsights(
  userId: string,
  range: CycleInsightsRange,
): Promise<CycleInsights> {
  const [today, settings, periods] = await Promise.all([
    cycleToday(userId),
    getCycleSettings(userId),
    listPeriods(userId),
  ]);
  const from =
    range === "all"
      ? "1900-01-01"
      : (insightsFrom(periods, settings, today, range) ?? "1900-01-01");
  const logs = await logsBetween(userId, from, today);
  return buildCycleInsights({ periods, logs, settings, today, range });
}

/** One month of the calendar, with logged and predicted days flagged. */
export async function getCycleMonth(
  userId: string,
  month: IsoMonth,
): Promise<CycleMonth> {
  if (!isIsoMonth(month)) throw new RangeError(`Not a month: ${month}`);
  const [today, settings, periods] = await Promise.all([
    cycleToday(userId),
    getCycleSettings(userId),
    listPeriods(userId),
  ]);
  const first = `${month}-01`;
  const last = addDays(`${nextMonth(month)}-01`, -1);
  const logs = await logsBetween(userId, first, last);
  const prediction = predictCycle(periods, settings, today);
  return buildCycleMonth(
    month,
    periods,
    logs,
    prediction,
    today,
    settings.periodLength,
  );
}

function nextMonth(month: IsoMonth): IsoMonth {
  const [year, m] = month.split("-").map(Number);
  return m === 12
    ? `${year + 1}-01`
    : `${year}-${String(m + 1).padStart(2, "0")}`;
}
