import assert from "node:assert/strict";
import { test } from "node:test";
import { checkInMessage, dueSlot, localClock } from "./cycle-check-in";
import { changedCycleSettings } from "./cycle-types";

test("the schedule follows the owner's local calendar day", () => {
  const now = new Date("2027-01-02T18:35:00Z");
  assert.deepEqual(localClock(now, "Asia/Kolkata"), {
    day: "2027-01-03",
    minute: 5,
  });
  assert.equal(localClock(now, null), null);
  assert.equal(localClock(now, "not/a-zone"), null);
  assert.deepEqual(localClock(now, "UTC"), { day: "2027-01-02", minute: 1115 });
});

test("each daytime window covers two five-minute ticks at a stable randomized time", () => {
  function schedule(day: string) {
    const times: number[][] = [[], [], []];
    for (let minute = 0; minute < 1440; minute += 5) {
      const slot = dueSlot("owner", day, minute);
      if (slot !== null) times[slot].push(minute);
    }
    return times;
  }
  const times = schedule("2027-01-03");
  assert.deepEqual(times, schedule("2027-01-03"));
  assert.notDeepEqual(times, schedule("2027-01-04"));
  for (const [slot, hour] of [9, 13, 18].entries()) {
    assert.equal(times[slot].length, 2);
    assert.ok(times[slot][0] >= hour * 60 && times[slot][1] < (hour + 2) * 60);
  }
});

test("logged mood suppresses every mood prompt, leaving only an outstanding afternoon period check", () => {
  const day = "2027-01-03";
  for (const slot of [0, 1, 2]) {
    assert.equal(
      checkInMessage(day, slot, { mood_due: false, period_due: false }),
      null,
    );
    const period = checkInMessage(day, slot, {
      mood_due: false,
      period_due: true,
    });
    if (slot === 1) {
      assert.match(period?.title ?? "", /period ended/);
      assert.doesNotMatch(period?.body ?? "", /mood/);
    } else assert.equal(period, null);
    const mood = checkInMessage(day, slot, {
      mood_due: true,
      period_due: false,
    });
    assert.match(mood?.body ?? "", /mood/);
    assert.equal(mood?.url, `/app/cycle/calendar?checkin=${day}-${slot}`);
  }
  assert.match(
    checkInMessage(day, 1, { mood_due: true, period_due: true })?.body ?? "",
    /flow and mood/,
  );
});

test("saving one preference preserves unrelated changes on a second device", () => {
  const initial = {
    cycleLength: 28,
    periodLength: 5,
    lutealLength: 14,
    moodCheckInsEnabled: true,
    periodCheckInsEnabled: true,
  };
  const phone = changedCycleSettings(initial, {
    ...initial,
    moodCheckInsEnabled: false,
  });
  const desktop = changedCycleSettings(initial, {
    ...initial,
    cycleLength: 31,
  });
  assert.deepEqual(
    { ...initial, ...phone, ...desktop },
    { ...initial, moodCheckInsEnabled: false, cycleLength: 31 },
  );
  assert.deepEqual(changedCycleSettings(initial, initial), {});
  assert.deepEqual(
    changedCycleSettings({ ...initial, periodCheckInsEnabled: false }, initial),
    { periodCheckInsEnabled: true },
  );
});
