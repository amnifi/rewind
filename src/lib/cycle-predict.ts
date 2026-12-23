import {
  CYCLE_LIMITS,
  type CycleCalendarDay,
  type CycleDayLog,
  type CycleHistoryEntry,
  type CycleMonth,
  type CycleOverview,
  type CyclePeriod,
  type CyclePhase,
  type CyclePrediction,
  type CycleSettings,
  type IsoDate,
  type IsoMonth,
} from "@/lib/cycle-types";

/**
 * Cycle predictions: pure functions over calendar days, with no database and
 * no clock (`today` is always passed in). Days are `IsoDate` strings and all
 * arithmetic goes through whole UTC day numbers, so time zones and daylight
 * saving never shift a date.
 */

const DAY_MS = 86_400_000;
/** Cycles outside this many days are left out of the averages. */
const MIN_CYCLE = 15;
const MAX_CYCLE = 60;
/** The prediction comes from this many of the latest usable cycles. */
const RECENT_CYCLES = 12;
/** Each cycle older than the newest counts this much less, compounding. */
const RECENCY_DECAY = 0.93;
/**
 * A cycle further than max(OUTLIER_MIN_DAYS, OUTLIER_SPREADS × robust spread)
 * from the median keeps only OUTLIER_WEIGHT of its weight.
 */
const OUTLIER_MIN_DAYS = 3;
const OUTLIER_SPREADS = 2.5;
const OUTLIER_WEIGHT = 0.1;
/** MAD times this estimates a standard deviation. */
const MAD_TO_SD = 1.4826;
/** A trend is a line through this many latest cycles, needing at least... */
const TREND_CYCLES = 6;
const TREND_MIN_CYCLES = 5;
/** ...this many days a cycle of change, a fit this good, and moves at most. */
const TREND_MIN_SLOPE = 0.5;
const TREND_MIN_FIT = 0.6;
const TREND_MAX_SHIFT = 3;
/** Half-width of the likely start range, and with too few cycles. */
const RANGE_MIN = 1;
const RANGE_MAX = 5;
const RANGE_UNKNOWN = 3;
/** Confidence: high within this half-width (with enough cycles), low from. */
const HIGH_RANGE = 2;
const LOW_RANGE = 4;
const HIGH_MIN_CYCLES = 4;
/** Days before ovulation the fertile window opens, and days after it ends. */
const FERTILE_BEFORE = 5;
const FERTILE_AFTER = 1;
const HISTORY_MAX = 12;

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_RE = /^(\d{4})-(\d{2})$/;

/** Whether `value` is a real calendar day, "YYYY-MM-DD", from 1900 on. */
export function isIsoDate(value: unknown): value is IsoDate {
  if (typeof value !== "string") return false;
  const match = DATE_RE.exec(value);
  if (!match) return false;
  const [year, month, day] = [
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
  ];
  if (year < 1900) return false;
  const check = new Date(Date.UTC(year, month - 1, day));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
}

/** Whether `value` is a real month, "YYYY-MM", from 1900 on. */
export function isIsoMonth(value: unknown): value is IsoMonth {
  if (typeof value !== "string") return false;
  const match = MONTH_RE.exec(value);
  if (!match) return false;
  const month = Number(match[2]);
  return Number(match[1]) >= 1900 && month >= 1 && month <= 12;
}

/** Whole days since 1970-01-01 for a valid day. */
function dayNumber(date: IsoDate): number {
  const [year, month, day] = date.split("-").map(Number);
  return Date.UTC(year, month - 1, day) / DAY_MS;
}

function fromDayNumber(n: number): IsoDate {
  return new Date(n * DAY_MS).toISOString().slice(0, 10);
}

/** `date` moved by `days` (negative goes back). */
export function addDays(date: IsoDate, days: number): IsoDate {
  return fromDayNumber(dayNumber(date) + days);
}

/** Days from `from` to `to`; negative when `to` is earlier. */
export function diffDays(to: IsoDate, from: IsoDate): number {
  return dayNumber(to) - dayNumber(from);
}

/** The last day of a period; one still going on counts as `openLength` long. */
export function periodEnd(period: CyclePeriod, openLength: number): IsoDate {
  return period.endDate ?? addDays(period.startDate, openLength - 1);
}

function byStart(periods: CyclePeriod[]): CyclePeriod[] {
  return [...periods].sort((a, b) =>
    a.startDate < b.startDate ? -1 : a.startDate > b.startDate ? 1 : 0,
  );
}

/**
 * Finished cycles, newest first: from each period's start to the next one's.
 * Every cycle is listed, odd lengths included, so the history shows what
 * happened; only predictions leave the odd ones out.
 */
export function cycleHistory(
  periods: CyclePeriod[],
  settings: CycleSettings,
): CycleHistoryEntry[] {
  const sorted = byStart(periods);
  const entries: CycleHistoryEntry[] = [];
  for (let i = 0; i < sorted.length - 1; i++) {
    const { startDate } = sorted[i];
    const end = periodEnd(sorted[i], settings.periodLength);
    entries.push({
      startDate,
      length: diffDays(sorted[i + 1].startDate, startDate),
      periodLength: diffDays(end, startDate) + 1,
    });
  }
  return entries.reverse();
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function weightedMean(values: number[], weights: number[]): number {
  const total = weights.reduce((sum, w) => sum + w, 0);
  return values.reduce((sum, v, i) => sum + v * weights[i], 0) / total;
}

/**
 * Weights for cycles listed newest first: recent ones count more, and ones
 * far from the usual length count much less (never zero).
 */
function cycleWeights(lengths: number[]): number[] {
  const middle = median(lengths);
  const spread =
    MAD_TO_SD * median(lengths.map((length) => Math.abs(length - middle)));
  const limit = Math.max(OUTLIER_MIN_DAYS, OUTLIER_SPREADS * spread);
  return lengths.map(
    (length, i) =>
      RECENCY_DECAY ** i *
      (Math.abs(length - middle) > limit ? OUTLIER_WEIGHT : 1),
  );
}

/**
 * The next cycle's length on a straight line through the latest cycles
 * (given newest first), when they change steadily enough; null otherwise.
 */
function trendLength(lengths: number[]): number | null {
  if (lengths.length < TREND_MIN_CYCLES) return null;
  const ys = lengths.slice(0, TREND_CYCLES).reverse();
  const n = ys.length;
  const meanX = (n - 1) / 2;
  const meanY = ys.reduce((sum, y) => sum + y, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  ys.forEach((y, x) => {
    sxy += (x - meanX) * (y - meanY);
    sxx += (x - meanX) ** 2;
    syy += (y - meanY) ** 2;
  });
  if (syy === 0) return null;
  const slope = sxy / sxx;
  const fit = (sxy * sxy) / (sxx * syy);
  if (Math.abs(slope) < TREND_MIN_SLOPE || fit < TREND_MIN_FIT) return null;
  return meanY + slope * (n - meanX);
}

/**
 * The next period, its likely range, ovulation and fertile window. Uses the
 * last 12 completed cycles of 15 to 60 days: recent ones count more, odd ones
 * far from the usual length count a tenth, and a steady trend over the latest
 * ones is followed (at most 3 days past the weighted mean). With fewer than 2
 * such cycles it uses the typical lengths in `settings`. Null with no period
 * logged (periods after `today` are ignored). A period that should have
 * started already keeps its date: callers see it as late
 * (`diffDays(nextPeriodStart, today)` is negative).
 */
export function predictCycle(
  periods: CyclePeriod[],
  settings: CycleSettings,
  today: IsoDate,
): CyclePrediction | null {
  const known = periods.filter((p) => p.startDate <= today);
  if (known.length === 0) return null;
  const last = byStart(known).at(-1) as CyclePeriod;

  const recent = cycleHistory(known, settings)
    .filter((c) => c.length >= MIN_CYCLE && c.length <= MAX_CYCLE)
    .slice(0, RECENT_CYCLES);
  const enough = recent.length >= 2;

  let averageCycleLength = settings.cycleLength;
  let averagePeriodLength = settings.periodLength;
  let halfWidth = RANGE_UNKNOWN;
  let trend: CyclePrediction["trend"] = null;

  if (enough) {
    const lengths = recent.map((c) => c.length);
    const weights = cycleWeights(lengths);
    const mean = weightedMean(lengths, weights);
    const line = trendLength(lengths);
    const estimate =
      line === null
        ? mean
        : Math.min(
            mean + TREND_MAX_SHIFT,
            Math.max(mean - TREND_MAX_SHIFT, line),
          );
    if (line !== null) trend = line > mean ? "longer" : "shorter";
    averageCycleLength = Math.min(
      MAX_CYCLE,
      Math.max(MIN_CYCLE, Math.round(estimate)),
    );

    const variance = weightedMean(
      lengths.map((length) => (length - mean) ** 2),
      weights,
    );
    halfWidth = Math.min(
      RANGE_MAX,
      Math.max(RANGE_MIN, Math.round(Math.sqrt(variance))),
    );

    const periodDays: number[] = [];
    const periodWeights: number[] = [];
    recent.forEach((c, i) => {
      if (
        c.periodLength >= CYCLE_LIMITS.periodLength.min &&
        c.periodLength <= CYCLE_LIMITS.periodLength.max
      ) {
        periodDays.push(c.periodLength);
        periodWeights.push(RECENCY_DECAY ** i);
      }
    });
    if (periodDays.length) {
      averagePeriodLength = Math.round(weightedMean(periodDays, periodWeights));
    }
  }

  const nextPeriodStart = addDays(last.startDate, averageCycleLength);
  const ovulationDate = addDays(nextPeriodStart, -settings.lutealLength);

  return {
    nextPeriodStart,
    nextPeriodEarliest: addDays(nextPeriodStart, -halfWidth),
    nextPeriodLatest: addDays(nextPeriodStart, halfWidth),
    nextPeriodEnd: addDays(nextPeriodStart, averagePeriodLength - 1),
    ovulationDate,
    fertileStart: addDays(ovulationDate, -FERTILE_BEFORE),
    fertileEnd: addDays(ovulationDate, FERTILE_AFTER),
    averageCycleLength,
    averagePeriodLength,
    basedOnCycles: enough ? recent.length : 0,
    trend,
    confidence:
      !enough || halfWidth >= LOW_RANGE
        ? "low"
        : recent.length >= HIGH_MIN_CYCLES && halfWidth <= HIGH_RANGE
          ? "high"
          : "medium",
  };
}

/**
 * The cycle day (1 is the period's first day) and phase of `date`, in the
 * cycle of the latest period starting on or before it. Order: period days,
 * follicular, fertile (not the ovulation day), ovulation, then luteal. Past
 * cycles use the luteal length implied by `prediction`. Once the next period
 * is due and not logged the phase stays luteal and the day keeps counting.
 * `openLength` is how long a period with no end date counts as; it defaults
 * to the prediction's average. Both are null before the first period.
 */
export function phaseOn(
  date: IsoDate,
  periods: CyclePeriod[],
  prediction: CyclePrediction | null,
  openLength: number = prediction?.averagePeriodLength ??
    CYCLE_LIMITS.periodLength.default,
): { cycleDay: number | null; phase: CyclePhase | null } {
  const sorted = byStart(periods);
  let index = -1;
  for (let i = 0; i < sorted.length && sorted[i].startDate <= date; i++)
    index = i;
  if (index < 0) return { cycleDay: null, phase: null };

  const current = sorted[index];
  const cycleDay = diffDays(date, current.startDate) + 1;
  if (date <= periodEnd(current, openLength)) {
    return { cycleDay, phase: "period" };
  }
  if (!prediction) return { cycleDay, phase: null };

  const next = sorted[index + 1];
  const luteal = diffDays(prediction.nextPeriodStart, prediction.ovulationDate);
  const nextStart = next ? next.startDate : prediction.nextPeriodStart;
  const ovulation = addDays(nextStart, -luteal);
  let phase: CyclePhase;
  if (date < addDays(ovulation, -FERTILE_BEFORE)) phase = "follicular";
  else if (date < ovulation) phase = "fertile";
  else if (date === ovulation) phase = "ovulation";
  else if (date <= addDays(ovulation, FERTILE_AFTER)) phase = "fertile";
  else phase = "luteal";
  return { cycleDay, phase };
}

function daysInMonth(month: IsoMonth): number {
  const [year, m] = month.split("-").map(Number);
  return new Date(Date.UTC(year, m, 0)).getUTCDate();
}

const inRange = (date: IsoDate, from: IsoDate, to: IsoDate) =>
  date >= from && date <= to;

/**
 * Every day of `month` with what to draw on it. Predicted period days never
 * overlap logged ones. `openLength` is how long a period with no end date
 * counts as; it defaults to the prediction's average.
 */
export function buildCycleMonth(
  month: IsoMonth,
  periods: CyclePeriod[],
  logs: CycleDayLog[],
  prediction: CyclePrediction | null,
  today: IsoDate,
  openLength: number = prediction?.averagePeriodLength ??
    CYCLE_LIMITS.periodLength.default,
): CycleMonth {
  const ranges = periods.map(
    (p) => [p.startDate, periodEnd(p, openLength)] as const,
  );
  const logByDate = new Map(logs.map((log) => [log.date, log]));
  const days: CycleCalendarDay[] = [];
  for (let n = 1; n <= daysInMonth(month); n++) {
    const date = `${month}-${String(n).padStart(2, "0")}`;
    const log = logByDate.get(date);
    const isPeriod = ranges.some(([from, to]) => inRange(date, from, to));
    const isPredictedPeriod =
      !isPeriod &&
      prediction !== null &&
      inRange(date, prediction.nextPeriodStart, prediction.nextPeriodEnd);
    days.push({
      date,
      isPeriod,
      isPredictedPeriod,
      isPossibleStart:
        !isPeriod &&
        !isPredictedPeriod &&
        prediction !== null &&
        inRange(
          date,
          prediction.nextPeriodEarliest,
          prediction.nextPeriodLatest,
        ),
      isFertile:
        prediction !== null &&
        inRange(date, prediction.fertileStart, prediction.fertileEnd),
      isOvulation: prediction !== null && date === prediction.ovulationDate,
      flow: log?.flow ?? null,
      hasLog:
        log !== undefined &&
        (log.flow !== null ||
          log.symptoms.length > 0 ||
          log.mood !== null ||
          log.notes !== ""),
      isToday: date === today,
    });
  }
  return { month, days };
}

/** Everything the Cycle home shows, from already-loaded rows. */
export function buildCycleOverview(
  periods: CyclePeriod[],
  settings: CycleSettings,
  todayLog: CycleDayLog | null,
  today: IsoDate,
): CycleOverview {
  const prediction = predictCycle(periods, settings, today);
  const { cycleDay, phase } = phaseOn(
    today,
    periods,
    prediction,
    settings.periodLength,
  );
  const activePeriod =
    periods.find(
      (p) =>
        p.startDate <= today && today <= periodEnd(p, settings.periodLength),
    ) ?? null;
  const openPeriod =
    periods.find((p) => p.endDate === null && p.startDate <= today) ?? null;
  return {
    today,
    cycleDay,
    phase,
    daysUntilNextPeriod: prediction
      ? diffDays(prediction.nextPeriodStart, today)
      : null,
    activePeriod,
    openPeriod,
    prediction,
    settings,
    todayLog,
    history: cycleHistory(periods, settings).slice(0, HISTORY_MAX),
  };
}
