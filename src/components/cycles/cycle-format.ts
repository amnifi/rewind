import { format } from "date-fns";
import type {
  CycleAccess,
  CycleOverview,
  CyclePhase,
  FlowLevel,
  IsoDate,
  IsoMonth,
  Mood,
  Symptom,
} from "@/lib/cycle-types";
import type { DateFormat } from "@/lib/date-format";

export const ACCESS_LABELS: Record<CycleAccess, string> = {
  view: "View only",
  edit: "Can edit",
};

/** Extracts a single non-empty `?owner=` query value from Next.js searchParams. */
export function resolveOwnerParam(
  value: string | string[] | undefined,
): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  return null;
}

/** Builds a Cycle section URL, keeping `?owner=` only for shared cycles. */
export function cycleHref(
  path:
    | "/app/cycle"
    | "/app/cycle/calendar"
    | "/app/cycle/history"
    | "/app/cycle/insights",
  opts?: {
    ownerId?: string | null;
    month?: IsoMonth | null;
    range?: string | null;
  },
): string {
  const params = new URLSearchParams();
  if (opts?.ownerId) params.set("owner", opts.ownerId);
  if (opts?.month) params.set("month", opts.month);
  if (opts?.range) params.set("range", opts.range);
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

export const FLOW_LABELS: Record<FlowLevel, string> = {
  spotting: "Spotting",
  light: "Light",
  medium: "Medium",
  heavy: "Heavy",
};

/** Visual droplet count / intensity level (1–4) for each flow level. */
export const FLOW_STRENGTH: Record<FlowLevel, 1 | 2 | 3 | 4> = {
  spotting: 1,
  light: 2,
  medium: 3,
  heavy: 4,
};

export const SYMPTOM_LABELS: Record<Symptom, string> = {
  cramps: "Cramps",
  headache: "Headache",
  bloating: "Bloating",
  tender_breasts: "Tender breasts",
  back_pain: "Back pain",
  acne: "Acne",
  fatigue: "Fatigue",
  nausea: "Nausea",
  cravings: "Cravings",
  insomnia: "Insomnia",
};

export const MOOD_LABELS: Record<Mood, string> = {
  happy: "Happy",
  calm: "Calm",
  energetic: "Energetic",
  sensitive: "Sensitive",
  sad: "Sad",
  anxious: "Anxious",
  irritable: "Irritable",
};

export const PHASE_LABELS: Record<CyclePhase, string> = {
  period: "Period",
  follicular: "Follicular",
  fertile: "Fertile window",
  ovulation: "Ovulation",
  luteal: "Luteal",
};

export const PHASE_DESCRIPTIONS: Record<CyclePhase, string> = {
  period: "Menstrual phase — rest and log flow or symptoms as they come.",
  follicular: "Follicular phase — leading up to your fertile window.",
  fertile: "Estimated fertile window around ovulation.",
  ovulation: "Estimated ovulation day.",
  luteal: "Luteal phase — the stretch leading into your next period.",
};

/** Parses "YYYY-MM-DD" into a local midnight Date without timezone shift. */
export function parseIsoDate(iso: IsoDate): Date {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day);
}

/** Parses "YYYY-MM" into the first day of that month in local time. */
export function parseIsoMonth(month: IsoMonth): Date {
  const [year, number] = month.split("-").map(Number);
  return new Date(year, number - 1, 1);
}

/** Formats a local Date into "YYYY-MM-DD". */
export function toIsoDate(date: Date): IsoDate {
  return format(date, "yyyy-MM-dd");
}

/** Formats a local Date into "YYYY-MM". */
export function toIsoMonth(date: Date): IsoMonth {
  return format(date, "yyyy-MM");
}

/** Signed day difference `to - from` between two ISO calendar dates. */
export function diffIsoDays(from: IsoDate, to: IsoDate): number {
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = to.split("-").map(Number);
  return Math.round(
    (Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000,
  );
}

/** Inclusive duration in days of a period from start to end. */
export function periodLengthDays(start: IsoDate, end: IsoDate): number {
  return Math.max(1, diffIsoDays(start, end) + 1);
}

/** Formats an ISO date using the user's chosen day/month order. */
export function formatIsoDate(
  iso: IsoDate,
  f: DateFormat,
  referenceToday?: IsoDate,
): string {
  const date = parseIsoDate(iso);
  const sameYear = referenceToday
    ? iso.slice(0, 4) === referenceToday.slice(0, 4)
    : false;
  return format(date, sameYear ? f.dayMonth : f.dayMonthYear);
}

/** Formats an ISO date with weekday, e.g. "Tuesday 15 December". */
export function formatLongIsoDate(
  iso: IsoDate,
  f: DateFormat,
  referenceToday?: IsoDate,
): string {
  const date = parseIsoDate(iso);
  const sameYear = referenceToday
    ? iso.slice(0, 4) === referenceToday.slice(0, 4)
    : false;
  return format(date, sameYear ? f.longDay : f.longDayYear);
}

/** Formats an inclusive date range cleanly, e.g. "12 Dec – 16 Dec". */
export function formatIsoRange(
  start: IsoDate,
  end: IsoDate,
  f: DateFormat,
  referenceToday?: IsoDate,
): string {
  if (start === end) return formatIsoDate(start, f, referenceToday);
  const startText = formatIsoDate(start, f, referenceToday);
  const endText = formatIsoDate(end, f, referenceToday);
  return `${startText} – ${endText}`;
}

/** "day" or "days", for a figure shown on its own with its unit beside it. */
export function dayUnit(count: number): string {
  return Math.abs(count) === 1 ? "day" : "days";
}

export function pluralDays(count: number): string {
  const abs = Math.abs(count);
  return `${abs} ${abs === 1 ? "day" : "days"}`;
}

/** Primary status headline and secondary caption for Cycle Home. */
export function statusCopy(
  overview: CycleOverview,
  ownerName?: string,
): {
  headline: string;
  subline: string;
} {
  const {
    today,
    cycleDay,
    phase,
    daysUntilNextPeriod,
    activePeriod,
    prediction,
  } = overview;
  const possessive = ownerName ? `${ownerName}'s` : "your";

  if (activePeriod) {
    const dayOfPeriod = Math.max(
      1,
      diffIsoDays(activePeriod.startDate, today) + 1,
    );
    return {
      headline: `Day ${dayOfPeriod} of ${possessive} period`,
      subline: activePeriod.endDate
        ? `Logged through day ${periodLengthDays(activePeriod.startDate, activePeriod.endDate)}`
        : ownerName
          ? "Currently ongoing."
          : "Mark when it ends to sharpen future estimates.",
    };
  }

  if (prediction && daysUntilNextPeriod !== null) {
    if (daysUntilNextPeriod < 0) {
      return {
        headline: `Period ${pluralDays(daysUntilNextPeriod)} late`,
        subline: ownerName
          ? "Cycles shift naturally — dates are estimates."
          : "Cycles shift naturally — log your period whenever it starts.",
      };
    }
    if (daysUntilNextPeriod === 0) {
      return {
        headline: "Period expected today",
        subline: ownerName
          ? "Based on logged cycle history."
          : "Log the first day once your period starts.",
      };
    }
    if (phase === "ovulation") {
      return {
        headline: "Estimated ovulation today",
        subline: `Period in ${pluralDays(daysUntilNextPeriod)}`,
      };
    }
    if (phase === "fertile") {
      const daysToOvulation = diffIsoDays(today, prediction.ovulationDate);
      if (daysToOvulation > 0) {
        return {
          headline: `Ovulation in ${pluralDays(daysToOvulation)}`,
          subline: `Period in ${pluralDays(daysUntilNextPeriod)}`,
        };
      }
    }
    return {
      headline: `Period in ${pluralDays(daysUntilNextPeriod)}`,
      subline: phase
        ? PHASE_DESCRIPTIONS[phase]
        : `Estimated from ${possessive} cycle.`,
    };
  }

  if (cycleDay !== null) {
    return {
      headline: `Cycle day ${cycleDay}`,
      subline: phase
        ? PHASE_DESCRIPTIONS[phase]
        : "Log periods to see upcoming estimates.",
    };
  }

  return {
    headline: "Start tracking your cycle",
    subline: "Log your last period to see estimates and daily notes.",
  };
}

/** Plain-language confidence summary under "Coming up". */
export function confidenceSummary(
  basedOnCycles: number,
  confidence: "low" | "medium" | "high",
  ownerName?: string,
  trend: "longer" | "shorter" | null = null,
): { text: string; badge: string } {
  const badge =
    confidence === "high"
      ? "High confidence"
      : confidence === "medium"
        ? "Medium confidence"
        : basedOnCycles >= 2
          ? "Low confidence"
          : "Early estimate";
  if (basedOnCycles === 0) {
    return {
      text: ownerName
        ? "Based on typical lengths (no completed cycles yet)"
        : "Based on your typical lengths (no completed cycles yet)",
      badge,
    };
  }
  const trendText = trend ? ` · Cycles getting ${trend}` : "";
  return {
    text: `Based on ${basedOnCycles} ${basedOnCycles === 1 ? "cycle" : "cycles"}, recent ones counting most${trendText}`,
    badge,
  };
}

/** Relative day label for upcoming dates, e.g. "Today", "Tomorrow", "In 6 days". */
export function relativeDayLabel(from: IsoDate, to: IsoDate): string {
  const diff = diffIsoDays(from, to);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  if (diff > 1) return `In ${diff} days`;
  return `${Math.abs(diff)} days ago`;
}
