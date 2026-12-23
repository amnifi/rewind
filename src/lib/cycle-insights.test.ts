import assert from "node:assert/strict";
import { test } from "node:test";
import { buildCycleInsights, parseInsightsRange } from "./cycle-insights";
import { addDays } from "./cycle-predict";
import type {
  CycleDayLog,
  CyclePeriod,
  CycleSettings,
  InsightPhase,
} from "./cycle-types";

const settings: CycleSettings = {
  cycleLength: 28,
  periodLength: 5,
  lutealLength: 14,
};

let seq = 0;
const period = (startDate: string, endDate: string | null): CyclePeriod => ({
  id: `p${++seq}`,
  startDate,
  endDate,
  notes: "",
});

/** Periods with these gaps (days) between starts, from `first`, 5 days each. */
function withGaps(first: string, gaps: number[]) {
  const starts = [first];
  for (const gap of gaps) starts.push(addDays(starts.at(-1) as string, gap));
  return starts.map((s) => period(s, addDays(s, 4)));
}

const log = (date: string, patch: Partial<CycleDayLog>): CycleDayLog => ({
  date,
  flow: null,
  symptoms: [],
  mood: null,
  notes: "",
  ...patch,
});

const byPhase = <T extends { phase: InsightPhase }>(rows: T[], phase: string) =>
  rows.find((row) => row.phase === phase) as T;

test("parseInsightsRange accepts 3, 6, 12 and all, else 6", () => {
  assert.equal(parseInsightsRange("3"), 3);
  assert.equal(parseInsightsRange("12"), 12);
  assert.equal(parseInsightsRange("all"), "all");
  assert.equal(parseInsightsRange("7"), 6);
  assert.equal(parseInsightsRange(undefined), 6);
  assert.equal(parseInsightsRange(["3"]), 6);
});

test("nothing logged gives empty insights", () => {
  const insights = buildCycleInsights({
    periods: [],
    logs: [],
    settings,
    today: "2026-12-16",
    range: 6,
  });
  assert.equal(insights.from, null);
  assert.deepEqual(insights.cycles, []);
  assert.equal(insights.summary.cyclesTracked, 0);
  assert.equal(insights.summary.averageCycle, null);
  assert.equal(insights.summary.averagePeriod, null);
  assert.equal(insights.summary.regularity, null);
  assert.equal(insights.summary.predictions, null);
  assert.equal(insights.loggedDays, 0);
  assert.equal(insights.symptoms.days, 0);
  assert.deepEqual(insights.flowByDay, []);
  assert.equal(insights.symptomsByPhase.length, 4);
});

test("one period only has no finished cycles", () => {
  const insights = buildCycleInsights({
    periods: [period("2026-12-01", null)],
    logs: [],
    settings,
    today: "2026-12-16",
    range: 6,
  });
  assert.equal(insights.from, "2026-12-01");
  assert.equal(insights.summary.cyclesTracked, 0);
  assert.equal(insights.summary.averageCycle, null);
});

test("regular cycles: last 6 of 7, averages, regularity and predictions", () => {
  const periods = withGaps("2026-05-01", [28, 28, 28, 28, 28, 28, 28]);
  const today = addDays(periods[7].startDate, 3);
  const insights = buildCycleInsights({
    periods,
    logs: [],
    settings,
    today,
    range: 6,
  });
  assert.equal(insights.from, periods[1].startDate);
  assert.equal(insights.cycles.length, 6);
  assert.equal(insights.cycles[0].startDate, periods[1].startDate);
  assert.equal(insights.summary.cyclesTracked, 6);
  assert.equal(insights.summary.averageCycle, 28);
  assert.equal(insights.summary.minCycle, 28);
  assert.equal(insights.summary.maxCycle, 28);
  assert.equal(insights.summary.averagePeriod, 5);
  assert.deepEqual(insights.summary.regularity, {
    level: "regular",
    spread: 0,
  });
  assert.deepEqual(insights.summary.predictions, { hits: 6, total: 6 });
});

test("range 3 keeps the 3 newest finished cycles", () => {
  const periods = withGaps("2026-05-01", [28, 28, 28, 28, 28, 28, 28]);
  const insights = buildCycleInsights({
    periods,
    logs: [],
    settings,
    today: addDays(periods[7].startDate, 3),
    range: 3,
  });
  assert.equal(insights.cycles.length, 3);
  assert.equal(insights.from, periods[4].startDate);
});

test("an odd 64-day cycle is plotted but left out of the averages", () => {
  const periods = withGaps("2026-01-01", [28, 64, 29, 27]);
  const insights = buildCycleInsights({
    periods,
    logs: [],
    settings,
    today: addDays(periods[4].startDate, 2),
    range: "all",
  });
  assert.deepEqual(
    insights.cycles.map((c) => [c.length, c.included]),
    [
      [28, true],
      [64, false],
      [29, true],
      [27, true],
    ],
  );
  assert.equal(insights.summary.cyclesTracked, 4);
  assert.equal(insights.summary.averageCycle, 28);
  assert.equal(insights.summary.maxCycle, 29);
  assert.deepEqual(insights.summary.regularity, {
    level: "regular",
    spread: 2,
  });
  assert.equal(insights.summary.predictions?.total, 3);
});

test("regularity levels follow the spread", () => {
  const level = (gaps: number[]) =>
    buildCycleInsights({
      periods: withGaps("2026-01-01", gaps),
      logs: [],
      settings,
      today: "2026-12-16",
      range: "all",
    }).summary.regularity?.level;
  assert.equal(level([25, 32, 28]), "regular");
  assert.equal(level([22, 34, 28]), "somewhat_irregular");
  assert.equal(level([20, 40, 28]), "irregular");
  assert.equal(level([28, 28]), undefined);
});

test("symptoms, mood and flow are grouped by phase and period day", () => {
  // Periods 1 Sep, 29 Sep, 27 Oct: past ovulation on 15 Sep.
  const periods = withGaps("2026-09-01", [28, 28]);
  const logs = [
    log("2026-08-20", { symptoms: ["headache"] }),
    log("2026-09-01", { flow: "heavy", symptoms: ["cramps"], mood: "sad" }),
    log("2026-09-02", { flow: "medium", symptoms: ["cramps"] }),
    log("2026-09-08", { notes: "walked" }),
    log("2026-09-15", { mood: "happy" }),
    log("2026-09-25", { symptoms: ["cravings"], mood: "irritable" }),
    log("2026-09-29", { flow: "medium" }),
    log("2026-12-01", { symptoms: ["acne"] }),
  ];
  const insights = buildCycleInsights({
    periods,
    logs,
    settings,
    today: "2026-11-10",
    range: "all",
  });

  assert.equal(insights.from, "2026-08-20");
  assert.equal(insights.loggedDays, 7);
  assert.equal(insights.symptoms.days, 4);
  assert.deepEqual(insights.symptoms.items, [
    { symptom: "cramps", days: 2 },
    { symptom: "headache", days: 1 },
    { symptom: "cravings", days: 1 },
  ]);

  const period_ = byPhase(insights.symptomsByPhase, "period");
  assert.equal(period_.days, 2);
  assert.equal(period_.counts.cramps, 2);
  const luteal = byPhase(insights.symptomsByPhase, "luteal");
  assert.equal(luteal.days, 1);
  assert.equal(luteal.counts.cravings, 1);
  assert.equal(byPhase(insights.symptomsByPhase, "follicular").days, 0);

  assert.equal(byPhase(insights.moodByPhase, "period").counts.sad, 1);
  assert.equal(byPhase(insights.moodByPhase, "ovulation").counts.happy, 1);
  assert.equal(byPhase(insights.moodByPhase, "luteal").counts.irritable, 1);
  assert.equal(byPhase(insights.moodByPhase, "follicular").days, 0);

  assert.deepEqual(insights.flowByDay, [
    { day: 1, average: 3.5, days: 2 },
    { day: 2, average: 3, days: 1 },
  ]);
});

test("a numbered range leaves out logs before it", () => {
  const periods = withGaps("2026-09-01", [28, 28]);
  const insights = buildCycleInsights({
    periods,
    logs: [log("2026-08-20", { symptoms: ["headache"] })],
    settings,
    today: "2026-11-10",
    range: 6,
  });
  assert.equal(insights.from, "2026-09-01");
  assert.equal(insights.symptoms.days, 0);
});
