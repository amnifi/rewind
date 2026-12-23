import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addDays,
  buildCycleMonth,
  buildCycleOverview,
  cycleHistory,
  diffDays,
  isIsoDate,
  isIsoMonth,
  phaseOn,
  predictCycle,
} from "./cycle-predict";
import type { CycleDayLog, CyclePeriod, CycleSettings } from "./cycle-types";

const settings: CycleSettings = {
  cycleLength: 28,
  periodLength: 5,
  lutealLength: 14,
};

let seq = 0;
const period = (
  startDate: string,
  endDate: string | null = null,
): CyclePeriod => ({ id: `p${++seq}`, startDate, endDate, notes: "" });

/** Periods starting every `gap` days from `first`, each lasting `len` days. */
function regular(first: string, gap: number, count: number, len = 5) {
  return Array.from({ length: count }, (_, i) => {
    const start = addDays(first, i * gap);
    return period(start, addDays(start, len - 1));
  });
}

/** Periods with these gaps (days) between starts, from `first`. */
function withGaps(first: string, gaps: number[]) {
  const starts = [first];
  for (const gap of gaps) starts.push(addDays(starts.at(-1) as string, gap));
  return starts.map((s) => period(s, addDays(s, 4)));
}

test("date helpers cross month, year and leap-day boundaries", () => {
  assert.equal(addDays("2024-02-28", 1), "2024-02-29");
  assert.equal(addDays("2024-02-29", 1), "2024-03-01");
  assert.equal(addDays("2023-02-28", 1), "2023-03-01");
  assert.equal(addDays("2024-12-31", 1), "2025-01-01");
  assert.equal(addDays("2025-01-01", -1), "2024-12-31");
  assert.equal(diffDays("2024-03-01", "2024-02-01"), 29);
  assert.equal(diffDays("2025-03-30", "2025-03-28"), 2);
});

test("isIsoDate and isIsoMonth accept only real days", () => {
  assert.ok(isIsoDate("2024-02-29"));
  assert.ok(!isIsoDate("2023-02-29"));
  assert.ok(!isIsoDate("2024-13-01"));
  assert.ok(!isIsoDate("2024-1-01"));
  assert.ok(!isIsoDate("tomorrow"));
  assert.ok(isIsoMonth("2024-12"));
  assert.ok(!isIsoMonth("2024-13"));
  assert.ok(!isIsoMonth("2024-00"));
});

test("no periods means no prediction", () => {
  assert.equal(predictCycle([], settings, "2025-01-10"), null);
  assert.deepEqual(phaseOn("2025-01-10", [], null), {
    cycleDay: null,
    phase: null,
  });
});

test("a single period predicts from the settings with low confidence", () => {
  const p = predictCycle(
    [period("2025-01-01", "2025-01-05")],
    settings,
    "2025-01-10",
  );
  assert.ok(p);
  assert.equal(p.nextPeriodStart, "2025-01-29");
  assert.equal(p.nextPeriodEnd, "2025-02-02");
  assert.equal(p.ovulationDate, "2025-01-15");
  assert.equal(p.fertileStart, "2025-01-10");
  assert.equal(p.fertileEnd, "2025-01-16");
  assert.equal(p.averageCycleLength, 28);
  assert.equal(p.averagePeriodLength, 5);
  assert.equal(p.basedOnCycles, 0);
  assert.equal(p.confidence, "low");
});

test("one completed cycle is not enough to leave the settings", () => {
  const p = predictCycle(withGaps("2025-01-01", [30]), settings, "2025-02-10");
  assert.ok(p);
  assert.equal(p.averageCycleLength, 28);
  assert.equal(p.confidence, "low");
});

test("a regular 28-day history is high confidence with exact dates", () => {
  const periods = regular("2024-10-01", 28, 5); // last start 2025-01-21
  const p = predictCycle(periods, settings, "2025-02-01");
  assert.ok(p);
  assert.equal(p.basedOnCycles, 4);
  assert.equal(p.averageCycleLength, 28);
  assert.equal(p.averagePeriodLength, 5);
  assert.equal(p.nextPeriodStart, "2025-02-18");
  assert.equal(p.nextPeriodEnd, "2025-02-22");
  assert.equal(p.ovulationDate, "2025-02-04");
  assert.equal(p.fertileStart, "2025-01-30");
  assert.equal(p.fertileEnd, "2025-02-05");
  assert.equal(p.confidence, "high");
});

test("two or three cycles are medium confidence", () => {
  const two = predictCycle(
    regular("2025-01-01", 28, 3),
    settings,
    "2025-03-10",
  );
  assert.equal(two?.basedOnCycles, 2);
  assert.equal(two?.confidence, "medium");
  const three = predictCycle(
    regular("2025-01-01", 28, 4),
    settings,
    "2025-04-10",
  );
  assert.equal(three?.basedOnCycles, 3);
  assert.equal(three?.confidence, "medium");
});

test("irregular history is low confidence with a wide range", () => {
  // gaps 24, 33, 27, 36 -> weighted mean 30, no clean trend
  const periods = withGaps("2024-09-01", [24, 33, 27, 36]);
  const p = predictCycle(periods, settings, "2025-02-01");
  assert.ok(p);
  assert.equal(p.basedOnCycles, 4);
  assert.equal(p.averageCycleLength, 30);
  assert.equal(p.trend, null);
  assert.equal(p.confidence, "low");
  assert.equal(diffDays(p.nextPeriodLatest, p.nextPeriodStart), 5);
  assert.equal(diffDays(p.nextPeriodStart, p.nextPeriodEarliest), 5);
  const last = periods.at(-1) as CyclePeriod;
  assert.equal(p.nextPeriodStart, addDays(last.startDate, 30));
});

test("cycles outside 15 to 60 days are left out of the averages", () => {
  // gaps 28, 90, 28, 10, 28 -> only the three 28s count
  const periods = withGaps("2024-06-01", [28, 90, 28, 10, 28]);
  const p = predictCycle(periods, settings, "2025-02-01");
  assert.ok(p);
  assert.equal(p.basedOnCycles, 3);
  assert.equal(p.averageCycleLength, 28);
  // but the history still lists every cycle, newest first
  const lengths = cycleHistory(periods, settings).map((c) => c.length);
  assert.deepEqual(lengths, [28, 10, 28, 90, 28]);
});

test("up to the last 12 cycles count, odd old ones barely", () => {
  const periods = withGaps("2024-01-01", [40, 40, 28, 28, 28, 28, 28, 28]);
  const p = predictCycle(periods, settings, "2025-06-01");
  assert.equal(p?.basedOnCycles, 8);
  assert.equal(p?.averageCycleLength, 28);
  assert.equal(p?.confidence, "high");
});

test("only the last 12 usable cycles are used", () => {
  const gaps = Array.from({ length: 15 }, () => 28);
  const p = predictCycle(withGaps("2023-01-01", gaps), settings, "2025-06-01");
  assert.equal(p?.basedOnCycles, 12);
});

test("identical cycles give a one-day range either side", () => {
  const p = predictCycle(regular("2025-01-01", 28, 5), settings, "2025-05-01");
  assert.ok(p);
  assert.equal(p.nextPeriodEarliest, addDays(p.nextPeriodStart, -1));
  assert.equal(p.nextPeriodLatest, addDays(p.nextPeriodStart, 1));
  assert.equal(p.trend, null);
});

test("with too few cycles the range is three days either side", () => {
  const p = predictCycle([period("2025-01-01")], settings, "2025-01-10");
  assert.ok(p);
  assert.equal(p.nextPeriodEarliest, "2025-01-26");
  assert.equal(p.nextPeriodLatest, "2025-02-01");
  assert.equal(p.trend, null);
});

test("cycles steadily getting longer or shorter are followed", () => {
  const longer = withGaps("2024-01-01", [26, 27, 28, 29, 30, 31]);
  const up = predictCycle(longer, settings, "2024-07-01");
  assert.equal(up?.trend, "longer");
  // the line says 32; never more than 3 days past the weighted mean
  assert.ok((up?.averageCycleLength ?? 0) >= 31);

  const shorter = withGaps("2024-01-01", [32, 31, 30, 29, 28, 27]);
  const down = predictCycle(shorter, settings, "2024-07-01");
  assert.equal(down?.trend, "shorter");
  assert.ok((down?.averageCycleLength ?? 99) <= 28);
});

test("one odd month barely moves the prediction", () => {
  const p = predictCycle(
    withGaps("2024-01-01", [28, 28, 28, 40, 28, 28, 28]),
    settings,
    "2024-09-01",
  );
  assert.equal(p?.averageCycleLength, 28);
});

test("an open period counts as the period length", () => {
  const open = period("2025-01-01");
  const p = predictCycle(
    [open],
    { ...settings, periodLength: 6 },
    "2025-01-03",
  );
  assert.equal(p?.nextPeriodEnd, "2025-02-03");
  const history = cycleHistory([open, period("2025-01-29")], {
    ...settings,
    periodLength: 6,
  });
  assert.equal(history[0].periodLength, 6);
  const overview = buildCycleOverview([open], settings, null, "2025-01-05");
  assert.equal(overview.activePeriod?.id, open.id);
  assert.equal(overview.phase, "period");
  const after = buildCycleOverview([open], settings, null, "2025-01-06");
  assert.equal(after.activePeriod, null);
  assert.equal(after.phase, "follicular");
  // Still open, so it can still be ended.
  assert.equal(after.openPeriod?.id, open.id);
});

test("a late period keeps its date and counts down below zero", () => {
  const periods = [period("2025-01-01", "2025-01-05")];
  const overview = buildCycleOverview(periods, settings, null, "2025-02-04");
  assert.equal(overview.prediction?.nextPeriodStart, "2025-01-29");
  assert.equal(overview.daysUntilNextPeriod, -6);
  assert.equal(overview.phase, "luteal");
  assert.equal(overview.cycleDay, 35);
});

test("periods after today are ignored", () => {
  const p = predictCycle(
    [period("2025-01-01", "2025-01-05"), period("2025-03-01")],
    settings,
    "2025-01-10",
  );
  assert.equal(p?.nextPeriodStart, "2025-01-29");
});

test("predictions cross month, year and leap-day boundaries", () => {
  const p = predictCycle(
    [period("2024-02-10", "2024-02-14")],
    settings,
    "2024-02-20",
  );
  assert.equal(p?.nextPeriodStart, "2024-03-09");
  const q = predictCycle(
    [period("2024-12-20", "2024-12-24")],
    settings,
    "2024-12-28",
  );
  assert.equal(q?.nextPeriodStart, "2025-01-17");
  assert.equal(q?.ovulationDate, "2025-01-03");
  assert.equal(q?.fertileStart, "2024-12-29");
  const leap = predictCycle(
    [period("2024-02-01", "2024-02-05")],
    { ...settings, cycleLength: 28 },
    "2024-02-10",
  );
  assert.equal(leap?.nextPeriodStart, "2024-02-29");
  assert.equal(leap?.nextPeriodEnd, "2024-03-04");
});

test("phaseOn walks through every phase of one cycle", () => {
  const periods = [period("2025-01-01", "2025-01-05")];
  const prediction = predictCycle(periods, settings, "2025-01-10");
  // ovulation 01-15, fertile 01-10..01-16, next 01-29
  const at = (d: string) => phaseOn(d, periods, prediction);
  assert.deepEqual(at("2024-12-31"), { cycleDay: null, phase: null });
  assert.deepEqual(at("2025-01-01"), { cycleDay: 1, phase: "period" });
  assert.deepEqual(at("2025-01-05"), { cycleDay: 5, phase: "period" });
  assert.deepEqual(at("2025-01-06"), { cycleDay: 6, phase: "follicular" });
  assert.deepEqual(at("2025-01-09"), { cycleDay: 9, phase: "follicular" });
  assert.deepEqual(at("2025-01-10"), { cycleDay: 10, phase: "fertile" });
  assert.deepEqual(at("2025-01-14"), { cycleDay: 14, phase: "fertile" });
  assert.deepEqual(at("2025-01-15"), { cycleDay: 15, phase: "ovulation" });
  assert.deepEqual(at("2025-01-16"), { cycleDay: 16, phase: "fertile" });
  assert.deepEqual(at("2025-01-17"), { cycleDay: 17, phase: "luteal" });
  assert.deepEqual(at("2025-01-28"), { cycleDay: 28, phase: "luteal" });
  assert.deepEqual(at("2025-02-10"), { cycleDay: 41, phase: "luteal" });
});

test("phaseOn places a past day in its own cycle", () => {
  const periods = regular("2024-12-01", 28, 3); // 12-01, 12-29, 01-26
  const prediction = predictCycle(periods, settings, "2025-02-01");
  // cycle 2 starts 12-29, next 01-26, ovulation 01-12
  assert.deepEqual(phaseOn("2025-01-12", periods, prediction), {
    cycleDay: 15,
    phase: "ovulation",
  });
  assert.deepEqual(phaseOn("2025-01-26", periods, prediction), {
    cycleDay: 1,
    phase: "period",
  });
});

test("phaseOn is null for phase when there is no prediction past the period", () => {
  const periods = [period("2025-01-01", "2025-01-05")];
  assert.deepEqual(phaseOn("2025-01-03", periods, null), {
    cycleDay: 3,
    phase: "period",
  });
  assert.deepEqual(phaseOn("2025-01-09", periods, null), {
    cycleDay: 9,
    phase: null,
  });
});

test("buildCycleMonth flags every day of the month", () => {
  const periods = [period("2025-01-01", "2025-01-05")];
  const prediction = predictCycle(periods, settings, "2025-01-10");
  const logs: CycleDayLog[] = [
    { date: "2025-01-02", flow: "heavy", symptoms: [], mood: null, notes: "" },
    {
      date: "2025-01-20",
      flow: null,
      symptoms: ["cramps"],
      mood: null,
      notes: "",
    },
    { date: "2025-01-21", flow: null, symptoms: [], mood: null, notes: "" },
  ];
  const { month, days } = buildCycleMonth(
    "2025-01",
    periods,
    logs,
    prediction,
    "2025-01-10",
  );
  assert.equal(month, "2025-01");
  assert.equal(days.length, 31);
  assert.equal(days[0].date, "2025-01-01");
  assert.equal(days[30].date, "2025-01-31");
  const on = (n: number) => days[n - 1];
  assert.ok(on(1).isPeriod && on(5).isPeriod && !on(6).isPeriod);
  assert.ok(!on(1).isPredictedPeriod);
  assert.equal(on(2).flow, "heavy");
  assert.ok(on(2).hasLog);
  assert.ok(on(20).hasLog && on(20).flow === null);
  assert.ok(!on(21).hasLog, "an empty log is not a log");
  assert.ok(on(10).isFertile && on(16).isFertile && !on(17).isFertile);
  assert.ok(on(15).isOvulation && !on(14).isOvulation);
  assert.ok(on(29).isPredictedPeriod && on(31).isPredictedPeriod);
  assert.ok(on(10).isToday && !on(11).isToday);
});

test("buildCycleMonth: predicted days never overlap logged ones", () => {
  const periods = [period("2025-01-01", "2025-01-05")];
  const prediction = {
    ...(predictCycle(periods, settings, "2025-01-10") as NonNullable<
      ReturnType<typeof predictCycle>
    >),
    nextPeriodStart: "2025-01-04",
    nextPeriodEnd: "2025-01-08",
  };
  const { days } = buildCycleMonth(
    "2025-01",
    periods,
    [],
    prediction,
    "2025-01-10",
  );
  for (const day of days) assert.ok(!(day.isPeriod && day.isPredictedPeriod));
  assert.ok(days[5].isPredictedPeriod && !days[3].isPredictedPeriod);
});

test("buildCycleMonth flags the days the next period could start", () => {
  // one period: next start 29 Jan, likely 26 Jan to 1 Feb, predicted 29 Jan–2 Feb
  const periods = [period("2025-01-01", "2025-01-05")];
  const prediction = predictCycle(periods, settings, "2025-01-10");
  const { days } = buildCycleMonth(
    "2025-01",
    periods,
    [],
    prediction,
    "2025-01-10",
  );
  const on = (d: number) => days[d - 1];
  assert.ok(!on(25).isPossibleStart);
  assert.ok(on(26).isPossibleStart && on(28).isPossibleStart);
  // predicted period days are drawn as predicted, not as possible starts
  assert.ok(on(29).isPredictedPeriod && !on(29).isPossibleStart);
  assert.ok(!on(3).isPossibleStart);
});

test("buildCycleMonth handles leap February and a missing prediction", () => {
  const leap = buildCycleMonth("2024-02", [], [], null, "2024-02-29");
  assert.equal(leap.days.length, 29);
  assert.ok(leap.days[28].isToday);
  assert.equal(
    buildCycleMonth("2025-02", [], [], null, "2025-02-01").days.length,
    28,
  );
  assert.ok(
    buildCycleMonth("2025-02", [], [], null, "2025-02-01").days.every(
      (d) =>
        !d.isPeriod && !d.isFertile && !d.isOvulation && !d.isPredictedPeriod,
    ),
  );
});

test("buildCycleMonth draws a period that crosses into the next month", () => {
  const periods = [period("2024-12-29", "2025-01-02")];
  const jan = buildCycleMonth("2025-01", periods, [], null, "2025-01-15");
  assert.ok(
    jan.days[0].isPeriod && jan.days[1].isPeriod && !jan.days[2].isPeriod,
  );
});

test("buildCycleOverview keeps the 12 newest cycles", () => {
  const periods = regular("2024-01-01", 28, 20);
  const overview = buildCycleOverview(periods, settings, null, "2025-07-01");
  assert.equal(overview.history.length, 12);
  assert.ok(overview.history[0].startDate > overview.history[11].startDate);
});

test("buildCycleOverview with no periods is empty", () => {
  const overview = buildCycleOverview([], settings, null, "2025-01-01");
  assert.equal(overview.cycleDay, null);
  assert.equal(overview.phase, null);
  assert.equal(overview.prediction, null);
  assert.equal(overview.daysUntilNextPeriod, null);
  assert.deepEqual(overview.history, []);
});
