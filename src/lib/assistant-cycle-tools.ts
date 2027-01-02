import { tool } from "ai";
import { z } from "zod";
import { BATCH_MAX, batchIds, eachItem } from "@/lib/assistant-batch";
import { parseInsightsRange } from "@/lib/cycle-insights";
import { isIsoDate, isIsoMonth } from "@/lib/cycle-predict";
import {
  getCycleHome,
  listCycleShares,
  listSharedWithMe,
  removeCycleShare,
  requireCycleAccess,
} from "@/lib/cycle-shares";
import {
  CYCLE_LIMITS,
  type CycleDayLog,
  type CyclePeriod,
  FLOW_LEVELS,
  type IsoDate,
  type IsoMonth,
  MOODS,
  SYMPTOMS,
} from "@/lib/cycle-types";
import {
  addPeriod,
  editPeriod,
  endPeriod,
  getCycleInsights,
  getCycleMonth,
  getCycleOverview,
  listPeriods,
  logsBetween,
  removePeriod,
  saveCycleSettings,
  saveDayLog,
} from "@/lib/cycles";

const CYCLE_URL = "/app/cycle";
const calendarUrl = (month: IsoMonth) =>
  `/app/cycle/calendar?month=${encodeURIComponent(month)}`;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_PATTERN = /^\d{4}-\d{2}$/;
/** Longest span get_day_logs reads, counting both ends. */
const DAY_LOG_SPAN_MAX = 92;
const DAY_MS = 86_400_000;

const isoDate = (what: string) =>
  z.string().regex(DATE_PATTERN, `${what} as YYYY-MM-DD, e.g. 2026-12-03.`);
const periodId = z
  .string()
  .min(1)
  .max(100)
  .describe("A period id from list_periods or log_period.");
const notes = z
  .string()
  .max(CYCLE_LIMITS.notesMax)
  .describe("Free text the user wrote; leave out to keep what is there.");
const ownerId = z
  .string()
  .min(1)
  .max(100)
  .optional()
  .describe(
    "Whose cycle: a user id from list_cycle_shares; leave out for the user's own (or, if they track none, the one cycle shared with them).",
  );

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/** "3 Dec 2026", from the calendar day itself, so no time zone applies. */
function dayLabel(date: IsoDate) {
  const [year, month, day] = date.split("-").map(Number);
  return `${day} ${MONTH_NAMES[month - 1]} ${year}`;
}

const periodTitle = (period: CyclePeriod) =>
  `Period from ${dayLabel(period.startDate)}`;

/**
 * Where a call's data comes from and how its links are written. For someone
 * else's cycle the results name the owner and links keep `?owner=`.
 */
type Reach = {
  ownerId: string;
  /** Empty for the user's own data; the owner's id and name otherwise. */
  ownerFields: { ownerId?: string; ownerName?: string };
  url: (path: string) => string;
};

/** The owner's data this call may read or write, or the refusal. */
async function reach(
  userId: string,
  owner: string | undefined,
  need: "read" | "write",
): Promise<Reach | { error: string }> {
  let target = owner;
  if (!target) {
    // A user who tracks no cycle of their own has no "own" default.
    const home = await getCycleHome(userId);
    if (!home.ownTracking) {
      if (home.sharedWithMe.length === 0) {
        return { error: "No one has shared a cycle with you." };
      }
      if (home.sharedWithMe.length > 1) {
        return {
          error:
            "Several people share their cycle with you: pass ownerId (see list_cycle_shares).",
        };
      }
      target = home.sharedWithMe[0].owner.id;
    }
  }
  const access = await requireCycleAccess(userId, target, need);
  if ("error" in access) return { error: access.error };
  const { viewer } = access;
  if (viewer.ownerId === userId) {
    return {
      ownerId: viewer.ownerId,
      ownerFields: {},
      url: (path) => path,
    };
  }
  const id = encodeURIComponent(viewer.ownerId);
  return {
    ownerId: viewer.ownerId,
    ownerFields: { ownerId: viewer.ownerId, ownerName: viewer.owner.name },
    url: (path) => `${path}${path.includes("?") ? "&" : "?"}owner=${id}`,
  };
}

/** The period as the tools return it, with the app link. */
const shownPeriod = (period: CyclePeriod, where: Reach) => ({
  ...where.ownerFields,
  id: period.id,
  title: periodTitle(period),
  url: where.url(CYCLE_URL),
  startDate: period.startDate,
  endDate: period.endDate,
  notes: period.notes,
});

const shownLog = (date: IsoDate, log: CycleDayLog | null, where: Reach) => ({
  ...where.ownerFields,
  id: date,
  title: `Log for ${dayLabel(date)}`,
  url: where.url(calendarUrl(date.slice(0, 7) as IsoMonth)),
  date,
  flow: log?.flow ?? null,
  symptoms: log?.symptoms ?? [],
  mood: log?.mood ?? null,
  notes: log?.notes ?? "",
  cleared: log === null,
});

/** Days from `from` to `to`, counting both ends. */
function daySpan(from: IsoDate, to: IsoDate) {
  return (
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS +
    1
  );
}

/**
 * Server-only: the assistant's tools for the Cycle module (periods, daily
 * logs, predictions and settings, and who shares with whom). They call the
 * same functions as the Cycle pages, so the rules stay the same. Cycle data
 * belongs to the user alone and is never space-scoped, so these tools ignore
 * the active space. Someone else's cycle is reached with `ownerId`, which
 * only works where that person has shared it with the user.
 */
export function cycleTools(userId: string) {
  return {
    get_cycle_overview: tool({
      description:
        "Read the cycle at a glance: today's date and cycle day, the phase, days until the next period (negative when it is late), the period going on today if any, the predicted next period with its fertile window and ovulation date, how confident that prediction is, the typical lengths in settings, today's log, and recent cycle history (length of each finished cycle). Dates are calendar days in the owner's own time zone. Predictions are estimates from past cycles, not reliable for contraception or medical decisions.",
      inputSchema: z.object({ ownerId }),
      execute: async ({ ownerId: owner }) => {
        const where = await reach(userId, owner, "read");
        if ("error" in where) return where;
        const overview = await getCycleOverview(where.ownerId, userId);
        return {
          ...overview,
          ...where.ownerFields,
          url: where.url(CYCLE_URL),
        };
      },
    }),

    get_cycle_calendar: tool({
      description:
        "Read one month of the cycle calendar: for every day, whether it is in a logged period, in the predicted next period, fertile or the predicted ovulation day, its flow, whether anything is logged that day, and whether it is today. Predicted days are estimates.",
      inputSchema: z.object({
        month: z
          .string()
          .regex(MONTH_PATTERN, "Use YYYY-MM, e.g. 2026-12.")
          .describe("The month to read, as YYYY-MM."),
        ownerId,
      }),
      execute: async ({ month, ownerId: owner }) => {
        if (!isIsoMonth(month)) {
          return { error: `${month} isn't a real month; use YYYY-MM.` };
        }
        const where = await reach(userId, owner, "read");
        if ("error" in where) return where;
        const calendar = await getCycleMonth(where.ownerId, month as IsoMonth);
        return {
          ...calendar,
          ...where.ownerFields,
          url: where.url(calendarUrl(month as IsoMonth)),
        };
      },
    }),

    get_cycle_insights: tool({
      description:
        "Read patterns in the cycle over a range (the last 3, 6 or 12 finished cycles, or all; 6 when left out): each finished cycle's length and period length (included false for cycles outside 15–60 days, which are left out of the averages), average cycle and period, shortest and longest cycle, regularity (regular, somewhat_irregular or irregular, from the spread in days; null under 3 cycles), how many past predictions landed within 2 days, symptom counts (out of days with a symptom), symptoms and moods by phase (period, follicular, ovulation including the fertile window, luteal; each with its day count), and the average flow (1 spotting to 4 heavy) on each day of a period. These are patterns in what was logged, not medical findings.",
      inputSchema: z.object({
        range: z
          .enum(["3", "6", "12", "all"])
          .optional()
          .describe(
            "How many finished cycles to look back over; 6 by default.",
          ),
        ownerId,
      }),
      execute: async ({ range, ownerId: owner }) => {
        const where = await reach(userId, owner, "read");
        if ("error" in where) return where;
        const parsed = parseInsightsRange(range);
        const insights = await getCycleInsights(where.ownerId, parsed);
        const query = parsed === 6 ? "" : `?range=${parsed}`;
        return {
          ...insights,
          ...where.ownerFields,
          url: where.url(`/app/cycle/insights${query}`),
        };
      },
    }),

    list_periods: tool({
      description:
        "List the logged periods, newest first, with their ids, start and end dates (end is null while still going) and notes.",
      inputSchema: z.object({
        limit: z
          .number()
          .int()
          .min(1)
          .max(24)
          .optional()
          .describe("How many to return, newest first (up to 24)."),
        ownerId,
      }),
      execute: async ({ limit, ownerId: owner }) => {
        const where = await reach(userId, owner, "read");
        if ("error" in where) return where;
        const periods = await listPeriods(where.ownerId, { limit });
        return {
          ...where.ownerFields,
          items: periods.map((period) => shownPeriod(period, where)),
        };
      },
    }),

    log_period: tool({
      description:
        "Log a period that started on startDate. Leave endDate out if it is still going; pass it once it has ended. Dates are calendar days in the user's time zone, not in the future, and may not overlap another period. If the user's date is unclear, ask before logging. Logging the start of a period on the day it began is the usual case. Returns the new period with its id.",
      inputSchema: z.object({
        startDate: isoDate("The first day of the period"),
        endDate: isoDate("The last day of the period")
          .optional()
          .describe("The last day, if it has ended. Leave out while ongoing."),
        notes: notes.optional(),
        ownerId,
      }),
      execute: async (input) => {
        const where = await reach(userId, input.ownerId, "write");
        if ("error" in where) return where;
        const result = await addPeriod(
          where.ownerId,
          {
            startDate: input.startDate,
            endDate: input.endDate,
            notes: input.notes,
          },
          { actorId: userId },
        );
        if ("error" in result) return { error: result.error };
        return shownPeriod(result.period, where);
      },
    }),

    edit_period: tool({
      description:
        "Change a logged period by id: its start or end date, or its notes. Pass endDate null to reopen a period that has ended (it is still going). Only the fields passed change. Returns the period as it is now.",
      inputSchema: z.object({
        id: periodId,
        startDate: isoDate("The new first day").optional(),
        endDate: isoDate("The new last day, or null to reopen it")
          .nullable()
          .optional(),
        notes: notes.optional(),
        ownerId,
      }),
      execute: async ({ id: periodId, ownerId: owner, ...change }) => {
        const where = await reach(userId, owner, "write");
        if ("error" in where) return where;
        const patch: {
          startDate?: IsoDate;
          endDate?: IsoDate | null;
          notes?: string;
        } = {};
        if (change.startDate !== undefined) patch.startDate = change.startDate;
        if (change.endDate !== undefined) patch.endDate = change.endDate;
        if (change.notes !== undefined) patch.notes = change.notes;
        const result = await editPeriod(where.ownerId, periodId, patch, {
          actorId: userId,
        });
        if ("error" in result) return { error: result.error };
        return shownPeriod(result.period, where);
      },
    }),

    end_period: tool({
      description:
        "Mark a period that is still going as ended on endDate (a calendar day in the user's time zone, not before its start or in the future). Returns the period as it is now.",
      inputSchema: z.object({
        id: periodId,
        endDate: isoDate("The last day of the period"),
        ownerId,
      }),
      execute: async ({ id: periodId, endDate, ownerId: owner }) => {
        const where = await reach(userId, owner, "write");
        if ("error" in where) return where;
        const result = await endPeriod(where.ownerId, periodId, endDate, {
          actorId: userId,
        });
        if ("error" in result) return { error: result.error };
        return shownPeriod(result.period, where);
      },
    }),

    delete_periods: tool({
      description:
        "Delete one or more logged periods by id. Can't be undone. Day logs on those days are kept. The user is asked to confirm once for the whole batch, so pass titles in the same order as ids.",
      inputSchema: z.object({
        ids: batchIds(periodId),
        titles: z
          .array(z.string().max(300))
          .max(BATCH_MAX)
          .describe(
            'Their titles, in the same order as ids, shown to the user when confirming, e.g. "Period from 3 Dec 2026".',
          ),
        ownerId,
      }),
      execute: async ({ ids, ownerId: owner }) => {
        const where = await reach(userId, owner, "write");
        if ("error" in where) return where;
        return eachItem(
          ids,
          (periodId) => periodId,
          async (periodId) => {
            const removed = await removePeriod(where.ownerId, periodId, {
              actorId: userId,
            });
            if ("error" in removed) return { error: removed.error };
            return shownPeriod(removed.period, where);
          },
        );
      },
    }),

    get_day_logs: tool({
      description:
        "Read what was logged on each day from `from` to `to`, inclusive: flow, symptoms, mood and notes. Days with nothing logged are left out. The range may cover at most 92 days.",
      inputSchema: z.object({
        from: isoDate("The first day"),
        to: isoDate("The last day"),
        ownerId,
      }),
      execute: async ({ from, to, ownerId: owner }) => {
        for (const day of [from, to]) {
          if (!isIsoDate(day)) {
            return { error: `${day} isn't a real date; use YYYY-MM-DD.` };
          }
        }
        const where = await reach(userId, owner, "read");
        if ("error" in where) return where;
        if (to < from) return { error: "`to` is before `from`." };
        if (daySpan(from, to) > DAY_LOG_SPAN_MAX) {
          return {
            error: `Read at most ${DAY_LOG_SPAN_MAX} days at a time; ask for a shorter range.`,
          };
        }
        const logs = await logsBetween(where.ownerId, from, to);
        return {
          ...where.ownerFields,
          items: logs.map((log: CycleDayLog) => shownLog(log.date, log, where)),
        };
      },
    }),

    log_day: tool({
      description:
        "Log what happened on one calendar day: flow (spotting, light, medium or heavy), symptoms, mood and notes. Only the fields passed change; pass null for flow or mood, or an empty symptoms list, to clear them. Logging flow on a day outside any period does not create a period. Returns the day's log as it is now, with its date as id.",
      inputSchema: z.object({
        date: isoDate("The day"),
        flow: z
          .enum(FLOW_LEVELS)
          .nullable()
          .optional()
          .describe("spotting, light, medium or heavy; null to clear."),
        symptoms: z
          .array(z.enum(SYMPTOMS))
          .max(SYMPTOMS.length)
          .optional()
          .describe("The symptoms that day; replaces what was there."),
        mood: z
          .enum(MOODS)
          .nullable()
          .optional()
          .describe("The mood that day; null to clear."),
        notes: notes.optional(),
        ownerId,
      }),
      execute: async ({ date, ownerId: owner, ...change }) => {
        const where = await reach(userId, owner, "write");
        if ("error" in where) return where;
        const patch: Partial<Omit<CycleDayLog, "date">> = {};
        if (change.flow !== undefined) patch.flow = change.flow;
        if (change.symptoms !== undefined) patch.symptoms = change.symptoms;
        if (change.mood !== undefined) patch.mood = change.mood;
        if (change.notes !== undefined) patch.notes = change.notes;
        const result = await saveDayLog(where.ownerId, date, patch, {
          actorId: userId,
        });
        if ("error" in result) return { error: result.error };
        return shownLog(date, result.log, where);
      },
    }),

    update_cycle_settings: tool({
      description:
        "Change the user's own typical cycle lengths, used for predictions until enough cycles are logged: cycleLength (days from one period's start to the next, 15 to 60), periodLength (days, 1 to 15) and lutealLength (days from ovulation to the next period, 8 to 18). Set moodCheckInsEnabled and periodCheckInsEnabled independently for personal push check-ins. Both default on. Only the values passed change. Returns the current settings. Settings are the user's own only: this takes no ownerId and can't change someone else's cycle settings.",
      inputSchema: z.object({
        moodCheckInsEnabled: z.boolean().optional(),
        periodCheckInsEnabled: z.boolean().optional(),
        cycleLength: z
          .number()
          .int()
          .min(CYCLE_LIMITS.cycleLength.min)
          .max(CYCLE_LIMITS.cycleLength.max)
          .optional(),
        periodLength: z
          .number()
          .int()
          .min(CYCLE_LIMITS.periodLength.min)
          .max(CYCLE_LIMITS.periodLength.max)
          .optional(),
        lutealLength: z
          .number()
          .int()
          .min(CYCLE_LIMITS.lutealLength.min)
          .max(CYCLE_LIMITS.lutealLength.max)
          .optional(),
      }),
      execute: async (input) => {
        const home = await getCycleHome(userId);
        if (!home.ownTracking) {
          return { error: "You don't track a cycle of your own." };
        }
        const patch = Object.fromEntries(
          Object.entries(input).filter(([, value]) => value !== undefined),
        );
        const result = await saveCycleSettings(userId, patch);
        if ("error" in result) return { error: result.error };
        return {
          id: "settings",
          title: "Cycle settings",
          url: "/app/settings/cycle",
          ...result.settings,
        };
      },
    }),

    list_cycle_shares: tool({
      description:
        "List who the user shares their cycle with (sharing) and whose cycles are shared with them (sharedWithMe), each with its access: view (read only) or edit. Pass an owner's id from sharedWithMe as ownerId in the other cycle tools to read or change their cycle. Call this first whenever the user asks about someone else's cycle. Sharing is granted only by the person in the app (Cycle › Share); the assistant can't add or change access.",
      inputSchema: z.object({}),
      execute: async () => {
        const [sharing, sharedWithMe] = await Promise.all([
          listCycleShares(userId),
          listSharedWithMe(userId),
        ]);
        return {
          sharing: sharing.map((share) => ({
            ...share,
            title: `Sharing with ${share.person.name}`,
            url: CYCLE_URL,
          })),
          sharedWithMe: sharedWithMe.map((shared) => ({
            ...shared,
            title: `${shared.owner.name}'s cycle`,
            url: `${CYCLE_URL}?owner=${encodeURIComponent(shared.owner.id)}`,
          })),
        };
      },
    }),

    stop_cycle_shares: tool({
      description:
        "Stop sharing the user's cycle with people (their share id from list_cycle_shares' sharing), or leave cycles shared with the user (its id from sharedWithMe). Nothing is deleted on either side. The user is asked to confirm once for the whole batch, so pass titles in the same order as ids.",
      inputSchema: z.object({
        ids: batchIds(z.string().min(1).max(100)),
        titles: z
          .array(z.string().max(300))
          .max(BATCH_MAX)
          .describe(
            'Their titles, in the same order as ids, shown to the user when confirming, e.g. "Sharing with Priya" or "Priya\'s cycle".',
          ),
      }),
      execute: async ({ ids, titles }) =>
        eachItem(
          ids.map((id, index) => ({ id, title: titles[index] ?? "" })),
          (item) => item.id,
          async (item) => {
            const removed = await removeCycleShare(userId, item.id);
            if ("error" in removed) return { error: removed.error };
            return { id: item.id, title: item.title, url: CYCLE_URL };
          },
        ),
    }),
  };
}
