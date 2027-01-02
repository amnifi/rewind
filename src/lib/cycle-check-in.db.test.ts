import assert from "node:assert/strict";
import { test } from "node:test";
import { and, eq } from "drizzle-orm";
import { cycleDayLog, cyclePeriod, user } from "@/db/schema";

const databaseURL = process.env.TEST_DATABASE_URL;

test("Cycle check-ins use current settings and retry only undelivered slots", {
  skip: !databaseURL,
}, async (t) => {
  process.env.DATABASE_URL = databaseURL;
  const { db } = await import("@/db");
  const { deliverCheckIn, dueSlot } = await import("./cycle-check-in");
  const { saveCycleSettings, getCycleSettings } = await import("./cycles");
  const { updateTimeZone } = await import("./time-zone");
  const id = crypto.randomUUID();
  await db
    .insert(user)
    .values({ id, name: "Test", email: `${id}@example.org` });
  t.after(async () => {
    await db.delete(user).where(eq(user.id, id));
    await db.$client.end();
  });
  assert.equal(await updateTimeZone(id, "Asia/Kolkata"), true);
  assert.equal(await updateTimeZone(id, "Asia/Kolkata"), false);
  assert.equal(await updateTimeZone(id, "Invalid/Zone"), false);
  const [account] = await db
    .select({ zone: user.timeZone })
    .from(user)
    .where(eq(user.id, id));
  assert.equal(account.zone, "Asia/Kolkata");
  await db.insert(cyclePeriod).values([
    { userId: id, startDate: "2026-12-01" },
    { userId: id, startDate: "2027-01-01" },
  ]);
  await saveCycleSettings(id, { moodCheckInsEnabled: false });
  await saveCycleSettings(id, { cycleLength: 30 });
  assert.equal((await getCycleSettings(id)).moodCheckInsEnabled, false);
  const sent: string[] = [];
  async function tick(day: string, offset = 0, accepted = 0) {
    let minute = 13 * 60;
    while (minute < 15 * 60 && dueSlot(id, day, minute) !== 1) minute++;
    assert.ok(minute < 15 * 60);
    const now = new Date(
      Date.parse(`${day}T00:00:00+05:30`) + (minute + offset) * 60000,
    );
    await deliverCheckIn(id, account.zone, now, async (_, message) => {
      sent.push(message.title);
      return accepted;
    });
  }
  await tick("2027-01-01");
  await tick("2027-01-03");
  assert.equal(sent.length, 0);
  await Promise.all([tick("2027-01-04"), tick("2027-01-04")]);
  assert.deepEqual(sent, ["Has your period ended?"]);
  await Promise.all([tick("2027-01-04", 5), tick("2027-01-04", 5)]);
  await tick("2027-01-04", 8);
  assert.equal(sent.length, 2);
  await tick("2027-01-05");
  await db
    .update(cyclePeriod)
    .set({ endDate: "2027-01-05" })
    .where(
      and(eq(cyclePeriod.userId, id), eq(cyclePeriod.startDate, "2027-01-01")),
    );
  await tick("2027-01-05", 5);
  await tick("2027-01-06");
  assert.equal(sent.length, 3);
  await saveCycleSettings(id, { moodCheckInsEnabled: true });
  await tick("2027-01-07");
  await db
    .insert(cycleDayLog)
    .values({ userId: id, date: "2027-01-07", mood: "calm" });
  await tick("2027-01-07", 5);
  assert.equal(sent.length, 4);
  await tick("2027-01-08", 0, 1);
  await tick("2027-01-08", 5);
  assert.equal(sent.length, 5);
  await tick("2027-01-09");
  await tick("2027-01-09", 10);
  assert.equal(sent.length, 6);
  await tick("2027-01-10");
  await saveCycleSettings(id, { moodCheckInsEnabled: false });
  await tick("2027-01-10", 5);
  assert.equal(sent.length, 7);
});
