/**
 * Demo data for local development: categories, revisions (some done today,
 * one overdue, spaced reviews part-way through, repeats, undated ones) and
 * about six months of cycle history with an ongoing period, all in the
 * user's Personal space and relative to today in their time zone.
 *
 *   pnpm db:seed:demo                      # the ADMIN_EMAIL account
 *   pnpm db:seed:demo -- you@example.com   # another local account
 *   pnpm db:seed:demo -- --reset           # replace its Personal revisions
 *   pnpm db:seed:demo -- --reset-cycle     # replace its cycle history too
 *   pnpm db:seed:demo -- --tz=Asia/Kolkata # times in this zone (default: the
 *                                          # account's, else this machine's)
 *
 * Never for production: it refuses to run with NODE_ENV=production. Team
 * spaces are never touched. Without --reset it stops if the account already
 * has Personal revisions. Categories belong to every space, so existing ones
 * with the demo names are reused and none are deleted. Cycle history is left
 * alone if the account has any periods or day logs. It all runs in one
 * transaction: a failure leaves the account as it was.
 */
import { TZDate } from "@date-fns/tz";
import { addDays, format } from "date-fns";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  category,
  cycleDayLog,
  cyclePeriod,
  itemCategory,
  reminder,
  reminderOccurrence,
  user,
} from "@/db/schema";
import type { FlowLevel, Mood, Symptom } from "@/lib/cycle-types";
import type { Repeat } from "@/lib/reminder-repeat";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const args = process.argv.slice(2);
const reset = args.includes("--reset");
const resetCycle = args.includes("--reset-cycle");
const tzArg = args.find((arg) => arg.startsWith("--tz="))?.slice(5);
const email = (
  args.find((arg) => !arg.startsWith("--")) ?? process.env.ADMIN_EMAIL
)?.toLowerCase();

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Demo data is for local development only.");
  }
  if (!email) {
    throw new Error("Pass an email, or set ADMIN_EMAIL in .env.local.");
  }
  const [owner] = await db
    .select({ id: user.id, timeZone: user.timeZone })
    .from(user)
    .where(eq(user.email, email));
  if (!owner) throw new Error(`No account with the email ${email}.`);
  const userId = owner.id;
  const timeZone =
    tzArg ?? owner.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;

  const result = await db.transaction(async (tx) => {
    if (reset) {
      // Cascades take occurrences and category links with them.
      await tx
        .delete(reminder)
        .where(
          and(eq(reminder.userId, userId), isNull(reminder.organizationId)),
        );
    }
    if (resetCycle) {
      await tx.delete(cycleDayLog).where(eq(cycleDayLog.userId, userId));
      await tx.delete(cyclePeriod).where(eq(cyclePeriod.userId, userId));
    }
    const [hasReminder] = await tx
      .select({ id: reminder.id })
      .from(reminder)
      .where(
        and(
          eq(reminder.userId, userId),
          isNull(reminder.organizationId),
          isNull(reminder.deletedAt),
        ),
      )
      .limit(1);
    const [hasPeriod] = await tx
      .select({ id: cyclePeriod.id })
      .from(cyclePeriod)
      .where(eq(cyclePeriod.userId, userId))
      .limit(1);
    const [hasDayLog] = await tx
      .select({ id: cycleDayLog.id })
      .from(cycleDayLog)
      .where(eq(cycleDayLog.userId, userId))
      .limit(1);
    if (hasReminder) {
      throw new Error(
        `${email} already has Personal revisions. Run again with --reset to replace them.`,
      );
    }
    // Cycle history is kept as it is; only an account without any gets the demo one.
    const skipCycle = Boolean(hasPeriod || hasDayLog);

    const today = new TZDate(new Date(), timeZone);
    /** A moment `days` from today at hh:mm in the user's zone. */
    const at = (days: number, hours: number, minutes = 0) => {
      const day = addDays(today, days);
      return new Date(
        new TZDate(
          day.getFullYear(),
          day.getMonth(),
          day.getDate(),
          hours,
          minutes,
          timeZone,
        ).getTime(),
      );
    };
    /** A calendar day `days` from today, as YYYY-MM-DD. */
    const isoDay = (days: number) => format(addDays(today, days), "yyyy-MM-dd");

    // Categories: the demo ones, reusing any the account already has by name.
    const wanted = [
      { name: "Study", color: "#8b5cf6", icon: "book" },
      { name: "Work", color: "#3b82f6", icon: "briefcase" },
      { name: "Home", color: "#22c55e", icon: "home" },
      { name: "Health", color: "#ec4899", icon: "heart" },
    ];
    const existing = await tx
      .select({ id: category.id, name: category.name })
      .from(category)
      .where(eq(category.userId, userId));
    const [{ last }] = await tx
      .select({ last: sql<number>`coalesce(max(${category.position}), -1)` })
      .from(category)
      .where(eq(category.userId, userId));
    const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
    const missing = wanted.filter(
      (want) => !existing.some((row) => same(row.name, want.name)),
    );
    const added = missing.length
      ? await tx
          .insert(category)
          .values(
            missing.map((want, index) => ({
              userId,
              ...want,
              position: Number(last) + 1 + index,
            })),
          )
          .returning({ id: category.id, name: category.name })
      : [];
    const categories = [...existing, ...added];
    const categoryId = (name: string) =>
      categories.find((row) => same(row.name, name))?.id as string;

    // Revisions
    type Seed = {
      title: string;
      notes?: string;
      category?: string;
      avatar?: string;
      avatarColor?: string;
      dueAt?: Date;
      completedAt?: Date;
      repeat?: Repeat;
      /** Spaced reviews already done, counting the first time. */
      reviewsDone?: number;
    };
    const spacedDays = [1, 4, 14, 30];
    const seeds: Seed[] = [
      {
        title: "Send invoice to the design client",
        category: "Work",
        avatar: "icon:mail",
        avatarColor: "#3b82f6",
        dueAt: at(-1, 17),
      },
      {
        title: "Morning run, 5 km",
        category: "Health",
        avatar: "icon:dumbbell",
        avatarColor: "#ec4899",
        dueAt: at(0, 7),
        completedAt: at(0, 7, 40),
      },
      {
        title: "Write stand-up notes",
        category: "Work",
        dueAt: at(0, 9, 30),
        completedAt: at(0, 9, 25),
      },
      {
        title: "Call mom",
        category: "Home",
        avatar: "icon:phone",
        avatarColor: "#22c55e",
        dueAt: at(0, 18, 30),
      },
      {
        title: "Physics: laws of motion formulas",
        notes: "F = ma, momentum, impulse. Redo the worked examples.",
        category: "Study",
        avatar: "icon:book",
        avatarColor: "#8b5cf6",
        // First time 4 days ago, reviewed the next day: review 3 is today.
        dueAt: at(-4, 19),
        repeat: { kind: "spaced", days: spacedDays },
        reviewsDone: 2,
      },
      {
        title: "Pay the electricity bill",
        category: "Home",
        avatar: "icon:wallet",
        avatarColor: "#f97316",
        dueAt: at(0, 20),
      },
      {
        title: "Take vitamins",
        category: "Health",
        avatar: "icon:pill",
        avatarColor: "#14b8a6",
        dueAt: at(0, 21),
        repeat: { kind: "interval", every: 1, unit: "day" },
      },
      {
        title: "Organic chemistry: aldehydes and ketones",
        category: "Study",
        avatar: "icon:book",
        avatarColor: "#8b5cf6",
        // Started 2 days ago and reviewed yesterday: review 3 is in 2 days.
        dueAt: at(-2, 18),
        repeat: { kind: "spaced", days: spacedDays },
        reviewsDone: 2,
      },
      {
        title: "Spanish vocabulary, unit 4",
        category: "Study",
        dueAt: at(1, 8),
        repeat: { kind: "spaced", days: spacedDays },
      },
      {
        title: "Dentist appointment",
        category: "Health",
        avatar: "icon:heart",
        avatarColor: "#ec4899",
        dueAt: at(3, 16),
      },
      {
        title: "Renew passport",
        category: "Home",
        avatar: "icon:plane",
        avatarColor: "#3b82f6",
        dueAt: at(5, 11),
      },
      {
        title: "Team retro",
        category: "Work",
        avatar: "icon:flag",
        avatarColor: "#eab308",
        dueAt: at(7, 15),
        repeat: { kind: "interval", every: 1, unit: "week" },
      },
      {
        title: "Read Atomic Habits, chapter 5",
        category: "Study",
      },
      { title: "Book flights for January" },
      {
        title: "Submit tax documents",
        category: "Work",
        dueAt: at(-2, 12),
        completedAt: at(-2, 11),
      },
    ];

    for (const [position, seed] of seeds.entries()) {
      const [row] = await tx
        .insert(reminder)
        .values({
          userId,
          organizationId: null,
          title: seed.title,
          notes: seed.notes ?? "",
          avatar: seed.avatar ?? null,
          avatarColor: seed.avatarColor ?? null,
          dueAt: seed.dueAt ?? null,
          remindAt: seed.completedAt || !seed.dueAt ? null : seed.dueAt,
          completedAt: seed.completedAt ?? null,
          repeat: seed.repeat ?? null,
          timeZone: seed.repeat ? timeZone : null,
          position,
        })
        .returning({ id: reminder.id });
      if (seed.category) {
        await tx.insert(itemCategory).values({
          userId,
          categoryId: categoryId(seed.category),
          reminderId: row.id,
        });
      }
      // Done reviews of a spaced revision, at the times its rule gives them.
      if (seed.repeat?.kind === "spaced" && seed.dueAt && seed.reviewsDone) {
        const first = new TZDate(seed.dueAt, timeZone);
        const times = [0, ...seed.repeat.days]
          .slice(0, seed.reviewsDone)
          .map((day) => new Date(addDays(first, day).getTime()));
        await tx.insert(reminderOccurrence).values(
          times.map((occursAt) => ({
            reminderId: row.id,
            userId,
            occursAt,
            completedAt: new Date(occursAt.getTime() + 20 * 60 * 1000),
          })),
        );
      }
    }

    const logs = skipCycle ? [] : await seedCycle(tx, userId, isoDay);
    return { added: added.length, revisions: seeds.length, skipCycle, logs };
  });
  console.log(
    `Demo data added for ${email}: ${result.added} new categories, ${result.revisions} revisions, ${result.skipCycle ? "existing cycle history kept" : `7 periods, ${result.logs.length} day logs`} (time zone ${timeZone}).`,
  );
}

/** Six finished cycles of 27–30 days, then a period that started yesterday
 * and is still going. */
async function seedCycle(
  tx: Tx,
  userId: string,
  isoDay: (days: number) => string,
) {
  // Cycle: six finished cycles of 27–30 days, then a period that started
  // yesterday and is still going.
  const lengths = [29, 27, 30, 28, 28, 29];
  const periodLengths = [5, 5, 6, 4, 5, 5];
  const flows: FlowLevel[] = [
    "medium",
    "heavy",
    "heavy",
    "medium",
    "light",
    "spotting",
  ];
  const periodSymptoms: Symptom[][] = [
    ["cramps", "fatigue"],
    ["cramps", "back_pain", "bloating"],
    ["cramps", "headache"],
    ["fatigue"],
    [],
    [],
  ];
  const periodMoods: Mood[] = [
    "sensitive",
    "irritable",
    "sad",
    "calm",
    "calm",
    "happy",
  ];

  let start = -1 - lengths.reduce((sum, days) => sum + days, 0);
  const logs: (typeof cycleDayLog.$inferInsert)[] = [];
  for (const [index, length] of lengths.entries()) {
    const days = periodLengths[index];
    await tx.insert(cyclePeriod).values({
      userId,
      startDate: isoDay(start),
      endDate: isoDay(start + days - 1),
      notes: index === 2 ? "Heavier than usual" : "",
    });
    for (let day = 0; day < days; day++) {
      logs.push({
        userId,
        date: isoDay(start + day),
        flow: flows[Math.min(day, flows.length - 1)],
        symptoms: periodSymptoms[day] ?? [],
        mood: periodMoods[day],
      });
    }
    // A few logs through the cycle, for Insights' phase patterns.
    const ovulation = start + length - 14;
    logs.push(
      {
        userId,
        date: isoDay(start + 9),
        symptoms: [],
        mood: "energetic",
      },
      {
        userId,
        date: isoDay(ovulation),
        symptoms: ["bloating"],
        mood: "happy",
      },
      {
        userId,
        date: isoDay(start + length - 3),
        symptoms: ["tender_breasts", "cravings", "acne"],
        mood: "anxious",
      },
      {
        userId,
        date: isoDay(start + length - 1),
        symptoms: ["bloating", "insomnia", "headache"],
        mood: "irritable",
      },
    );
    start += length;
  }
  // The ongoing period: yesterday and today.
  await tx.insert(cyclePeriod).values({ userId, startDate: isoDay(-1) });
  logs.push(
    {
      userId,
      date: isoDay(-1),
      flow: "medium",
      symptoms: ["cramps", "fatigue"],
      mood: "sensitive",
    },
    {
      userId,
      date: isoDay(0),
      flow: "heavy",
      symptoms: ["cramps", "back_pain"],
      mood: "calm",
      notes: "Hot water bottle helps",
    },
  );
  await tx.insert(cycleDayLog).values(logs);

  return logs;
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
