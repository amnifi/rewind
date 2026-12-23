import {
  addDays,
  cycleHistory,
  diffDays,
  phaseOn,
  predictCycle,
} from "@/lib/cycle-predict";
import {
  CYCLE_LIMITS,
  type CycleDayLog,
  type CycleInsights,
  type CycleInsightsRange,
  type CyclePeriod,
  type CyclePhase,
  type CycleSettings,
  FLOW_LEVELS,
  INSIGHT_PHASES,
  type InsightPhase,
  type IsoDate,
  MOODS,
  type Mood,
  SYMPTOMS,
  type Symptom,
} from "@/lib/cycle-types";

/**
 * Cycle Insights: patterns in one person's periods and day logs. Pure, like
 * `cycle-predict.ts`: no database and no clock. The Insights page and the
 * `get_cycle_insights` tool both read these figures, so they always agree.
 */

const DEFAULT_RANGE: CycleInsightsRange = 6;
/** A past prediction counts as a hit within this many days. */
const HIT_DAYS = 2;
const REGULAR_SPREAD = 7;
const SOMEWHAT_SPREAD = 14;
const MIN_REGULARITY_CYCLES = 3;
const MIN_PREDICTIONS = 2;

/** `?range=` or a tool's range: "3", "6", "12" or "all"; 6 otherwise. */
export function parseInsightsRange(value: unknown): CycleInsightsRange {
  if (value === "all") return "all";
  if (value === "3" || value === 3) return 3;
  if (value === "6" || value === 6) return 6;
  if (value === "12" || value === 12) return 12;
  return DEFAULT_RANGE;
}

const isUsable = (length: number) =>
  length >= CYCLE_LIMITS.cycleLength.min &&
  length <= CYCLE_LIMITS.cycleLength.max;

const mean = (values: number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

const startOrder = (a: CyclePeriod, b: CyclePeriod) =>
  a.startDate < b.startDate ? -1 : a.startDate > b.startDate ? 1 : 0;

/** Insights' phase for a cycle phase: the fertile window joins ovulation. */
const insightPhase = (phase: CyclePhase): InsightPhase =>
  phase === "fertile" ? "ovulation" : phase;

const zeros = <K extends string>(keys: readonly K[]) =>
  Object.fromEntries(keys.map((key) => [key, 0])) as Record<K, number>;

const hasAnything = (log: CycleDayLog) =>
  log.flow !== null ||
  log.symptoms.length > 0 ||
  log.mood !== null ||
  log.notes !== "";

/**
 * The first day a range covers: the start of its oldest finished cycle, or
 * of the first period when there are fewer cycles than the range. "all" also
 * reaches back to the earliest log. Null with no periods (and, for "all", no
 * logs).
 */
export function insightsFrom(
  periods: CyclePeriod[],
  settings: CycleSettings,
  today: IsoDate,
  range: CycleInsightsRange,
  logs: CycleDayLog[] = [],
): IsoDate | null {
  const known = periods.filter((p) => p.startDate <= today).sort(startOrder);
  const first = known[0]?.startDate ?? null;
  if (range === "all") {
    const earliestLog = logs.reduce<IsoDate | null>(
      (min, log) => (min === null || log.date < min ? log.date : min),
      null,
    );
    if (first === null) return earliestLog;
    return earliestLog !== null && earliestLog < first ? earliestLog : first;
  }
  const finished = cycleHistory(known, settings);
  if (finished.length >= range) return finished[range - 1].startDate;
  return first;
}

/** Everything the Insights tab shows, from already-loaded rows. */
export function buildCycleInsights({
  periods,
  logs,
  settings,
  today,
  range,
}: {
  periods: CyclePeriod[];
  logs: CycleDayLog[];
  settings: CycleSettings;
  today: IsoDate;
  range: CycleInsightsRange;
}): CycleInsights {
  const known = periods.filter((p) => p.startDate <= today).sort(startOrder);
  const shownLogs = logs.filter((log) => log.date <= today);
  const from = insightsFrom(known, settings, today, range, shownLogs);

  // Finished cycles, newest first, then cut to the range.
  const history = cycleHistory(known, settings);
  const inRange = range === "all" ? history : history.slice(0, range);
  const cycles = [...inRange].reverse().map((entry) => ({
    startDate: entry.startDate,
    length: entry.length,
    periodLength: entry.periodLength,
    included: isUsable(entry.length),
  }));
  const usable = cycles.filter((c) => c.included);
  const lengths = usable.map((c) => c.length);

  const spread = lengths.length
    ? Math.max(...lengths) - Math.min(...lengths)
    : 0;
  const regularity =
    usable.length >= MIN_REGULARITY_CYCLES
      ? {
          level:
            spread <= REGULAR_SPREAD
              ? ("regular" as const)
              : spread <= SOMEWHAT_SPREAD
                ? ("somewhat_irregular" as const)
                : ("irregular" as const),
          spread,
        }
      : null;

  // Replay the prediction made the day before each usable cycle ended.
  let hits = 0;
  let total = 0;
  for (const cycle of usable) {
    const index = known.findIndex((p) => p.startDate === cycle.startDate);
    const actual = known[index + 1]?.startDate;
    if (index < 0 || !actual) continue;
    const prediction = predictCycle(
      known.slice(0, index + 1),
      settings,
      addDays(actual, -1),
    );
    if (!prediction) continue;
    total++;
    if (Math.abs(diffDays(prediction.nextPeriodStart, actual)) <= HIT_DAYS) {
      hits++;
    }
  }

  // Day logs in range, by phase.
  const prediction = predictCycle(known, settings, today);
  const symptomCounts = zeros(SYMPTOMS);
  let symptomDays = 0;
  let loggedDays = 0;
  const symptomsByPhase = INSIGHT_PHASES.map((phase) => ({
    phase,
    days: 0,
    counts: zeros<Symptom>(SYMPTOMS),
  }));
  const moodByPhase = INSIGHT_PHASES.map((phase) => ({
    phase,
    days: 0,
    counts: zeros<Mood>(MOODS),
  }));
  const flowTotals = new Map<number, { sum: number; days: number }>();

  for (const log of shownLogs) {
    if (from !== null && log.date < from) continue;
    if (!hasAnything(log)) continue;
    loggedDays++;
    if (log.symptoms.length > 0) {
      symptomDays++;
      for (const symptom of log.symptoms) symptomCounts[symptom]++;
    }

    const { cycleDay, phase } = phaseOn(
      log.date,
      known,
      prediction,
      settings.periodLength,
    );
    if (phase === null) continue;
    const group = insightPhase(phase);
    if (log.symptoms.length > 0) {
      const row = symptomsByPhase.find((r) => r.phase === group);
      if (row) {
        row.days++;
        for (const symptom of log.symptoms) row.counts[symptom]++;
      }
    }
    if (log.mood !== null) {
      const row = moodByPhase.find((r) => r.phase === group);
      if (row) {
        row.days++;
        row.counts[log.mood]++;
      }
    }
    if (phase === "period" && log.flow !== null && cycleDay !== null) {
      const totals = flowTotals.get(cycleDay) ?? { sum: 0, days: 0 };
      totals.sum += FLOW_LEVELS.indexOf(log.flow) + 1;
      totals.days++;
      flowTotals.set(cycleDay, totals);
    }
  }

  return {
    today,
    range,
    from,
    cycles,
    summary: {
      cyclesTracked: cycles.length,
      averageCycle: lengths.length ? Math.round(mean(lengths)) : null,
      minCycle: lengths.length ? Math.min(...lengths) : null,
      maxCycle: lengths.length ? Math.max(...lengths) : null,
      averagePeriod: usable.length
        ? Math.round(mean(usable.map((c) => c.periodLength)))
        : null,
      regularity,
      predictions: total >= MIN_PREDICTIONS ? { hits, total } : null,
    },
    loggedDays,
    symptoms: {
      days: symptomDays,
      items: SYMPTOMS.map((symptom) => ({
        symptom,
        days: symptomCounts[symptom],
      }))
        .filter((item) => item.days > 0)
        .sort((a, b) => b.days - a.days),
    },
    symptomsByPhase,
    moodByPhase,
    flowByDay: [...flowTotals.entries()]
      .sort(([a], [b]) => a - b)
      .map(([day, { sum, days }]) => ({
        day,
        average: Math.round((sum / days) * 10) / 10,
        days,
      })),
  };
}
