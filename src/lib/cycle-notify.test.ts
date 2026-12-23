import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildCycleMessage,
  type CycleNoticeInput,
  formatCycleDays,
  mergeNotifyRecipients,
  withinNotifyWindow,
} from "./cycle-notify";

const base: CycleNoticeInput = {
  event: "started",
  ownerId: "o1",
  ownerName: "Asha",
  actorName: null,
  forOwner: false,
  periodId: "p1",
  startDate: "2026-12-14",
  endDate: null,
};

test("started, owner acting", () => {
  assert.deepEqual(buildCycleMessage(base), {
    title: "Asha's period started",
    body: "Mon 14 Dec",
    url: "/app/cycle?owner=o1",
    tag: "cycle-p1",
  });
});

test("started, grantee acting", () => {
  const m = buildCycleMessage({ ...base, actorName: "Ben" });
  assert.equal(m.title, "Asha's period started");
  assert.equal(m.body, "Mon 14 Dec · by Ben");
});

test("ended uses the end date", () => {
  const input = { ...base, event: "ended", endDate: "2026-12-18" } as const;
  const m = buildCycleMessage(input);
  assert.equal(m.title, "Asha's period ended");
  assert.equal(m.body, "Fri 18 Dec");
  assert.equal(
    buildCycleMessage({ ...input, actorName: "Ben" }).body,
    "Fri 18 Dec · by Ben",
  );
});

test("logged shows the range", () => {
  const input = { ...base, event: "logged", endDate: "2026-12-18" } as const;
  assert.equal(buildCycleMessage(input).title, "Asha logged a period");
  assert.equal(buildCycleMessage(input).body, "Mon 14 – Fri 18 Dec");
  assert.equal(
    buildCycleMessage({ ...input, actorName: "Ben" }).body,
    "Mon 14 – Fri 18 Dec · by Ben",
  );
});

test("owner as recipient gets the second-person copy and the plain url", () => {
  const owner = { ...base, forOwner: true, actorName: "Ben" };
  const started = buildCycleMessage(owner);
  assert.equal(started.title, "Your period start was logged");
  assert.equal(started.url, "/app/cycle");
  assert.equal(started.body, "Mon 14 Dec · by Ben");
  assert.equal(
    buildCycleMessage({ ...owner, event: "ended", endDate: "2026-12-16" })
      .title,
    "Your period end was logged",
  );
  assert.equal(
    buildCycleMessage({ ...owner, event: "logged", endDate: "2026-12-16" })
      .title,
    "A period was logged for you",
  );
});

test("date ranges across months, years, and a single day", () => {
  assert.equal(
    formatCycleDays("2026-11-30", "2026-12-04"),
    "Mon 30 Nov – Fri 4 Dec",
  );
  assert.equal(
    formatCycleDays("2026-12-30", "2027-01-02"),
    "Wed 30 Dec 2026 – Sat 2 Jan 2027",
  );
  assert.equal(formatCycleDays("2026-12-14", "2026-12-14"), "Mon 14 Dec");
  assert.equal(formatCycleDays("2026-12-14", null), "Mon 14 Dec");
});

test("the 3 day window", () => {
  const today = "2026-12-15";
  assert.equal(withinNotifyWindow("2026-12-15", today), true);
  assert.equal(withinNotifyWindow("2026-12-12", today), true);
  assert.equal(withinNotifyWindow("2026-12-11", today), false);
  assert.equal(withinNotifyWindow("2026-12-16", today), false);
  assert.equal(withinNotifyWindow("2026-12-31", "2027-01-02"), true);
});

test("recipients: owner acting excludes the owner", () => {
  assert.deepEqual(mergeNotifyRecipients(["b", "c"], "o", "o"), ["b", "c"]);
});

test("recipients: a grantee acting notifies the owner and the others, not themselves", () => {
  assert.deepEqual(mergeNotifyRecipients(["b", "c"], "o", "b"), ["c", "o"]);
});

test("recipients are deduped and may be empty", () => {
  assert.deepEqual(mergeNotifyRecipients(["b", "b", "o"], "o", "c"), [
    "b",
    "o",
  ]);
  assert.deepEqual(mergeNotifyRecipients([], "o", "o"), []);
  assert.deepEqual(mergeNotifyRecipients(["b"], "o", "b"), ["o"]);
});
