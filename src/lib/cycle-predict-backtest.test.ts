import assert from "node:assert/strict";
import { test } from "node:test";
import { addDays, cycleHistory, diffDays, predictCycle } from "./cycle-predict";
import type { CyclePeriod, CycleSettings, IsoDate } from "./cycle-types";

/**
 * Replays the old method (plain mean of the last 6 usable cycles) and the
 * current `predictCycle` over synthetic histories, predicting each period
 * from the ones before it, and counts hits within 2 days. The new method has
 * to do at least as well everywhere, and better where it was meant to.
 */

const settings: CycleSettings = {
  cycleLength: 28,
  periodLength: 5,
  lutealLength: 14,
};
const HIT = 2;

/** Today's-before method, kept here as the baseline. */
function oldNextStart(periods: CyclePeriod[]): IsoDate {
  const recent = cycleHistory(periods, settings)
    .filter((c) => c.length >= 15 && c.length <= 60)
    .slice(0, 6);
  const length =
    recent.length >= 2
      ? Math.round(recent.reduce((s, c) => s + c.length, 0) / recent.length)
      : settings.cycleLength;
  return addDays(periods.at(-1)?.startDate as IsoDate, length);
}

/** A small seeded generator so every run sees the same histories. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

function fromGaps(gaps: number[]): CyclePeriod[] {
  const starts: IsoDate[] = ["2024-01-01"];
  for (const gap of gaps) starts.push(addDays(starts.at(-1) as IsoDate, gap));
  return starts.map((startDate, i) => ({
    id: `p${i}`,
    startDate,
    endDate: addDays(startDate, 4),
    notes: "",
  }));
}

/** Hits for both methods, predicting periods[3..] from the ones before. */
function score(periods: CyclePeriod[]) {
  let oldHits = 0;
  let newHits = 0;
  for (let k = 3; k < periods.length; k++) {
    const before = periods.slice(0, k);
    const actual = periods[k].startDate;
    const today = addDays(actual, -1);
    if (Math.abs(diffDays(oldNextStart(before), actual)) <= HIT) oldHits++;
    const p = predictCycle(before, settings, today);
    if (p && Math.abs(diffDays(p.nextPeriodStart, actual)) <= HIT) newHits++;
  }
  return { oldHits, newHits };
}

function sum(histories: number[][]) {
  return histories
    .map((gaps) => score(fromGaps(gaps)))
    .reduce(
      (a, b) => ({
        oldHits: a.oldHits + b.oldHits,
        newHits: a.newHits + b.newHits,
      }),
      { oldHits: 0, newHits: 0 },
    );
}

const SEEDS = [1, 2, 3, 4, 5];
const noisy = (seed: number, n: number, base: number, spread: number) => {
  const r = rng(seed);
  return Array.from(
    { length: n },
    () => base + Math.round((r() * 2 - 1) * spread),
  );
};

test("regular ±1 day: at least as accurate as before", () => {
  const { oldHits, newHits } = sum(SEEDS.map((s) => noisy(s, 16, 28, 1)));
  assert.ok(newHits >= oldHits, `new ${newHits} vs old ${oldHits}`);
});

test("one odd 40-day month: more accurate than before", () => {
  const histories = SEEDS.map((s) => {
    const gaps = noisy(s, 16, 28, 1);
    gaps[6] = 40;
    return gaps;
  });
  const { oldHits, newHits } = sum(histories);
  assert.ok(newHits > oldHits, `new ${newHits} vs old ${oldHits}`);
});

test("steady drift of +0.7 day per cycle: more accurate than before", () => {
  const histories = SEEDS.map((s) => {
    const r = rng(s);
    return Array.from({ length: 16 }, (_, i) =>
      Math.round(25 + 0.7 * i + (r() - 0.5)),
    );
  });
  const { oldHits, newHits } = sum(histories);
  assert.ok(newHits > oldHits, `new ${newHits} vs old ${oldHits}`);
});

test("irregular 24–34 days: at least as accurate as before", () => {
  const { oldHits, newHits } = sum(SEEDS.map((s) => noisy(s, 16, 29, 5)));
  assert.ok(newHits >= oldHits, `new ${newHits} vs old ${oldHits}`);
});
