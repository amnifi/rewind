/**
 * The Cycle module's shared contract: period tracking, daily logs and
 * predictions. Data layer (`src/lib/cycles.ts`, `cycle-predict.ts`), server
 * actions (`src/app/app/cycle/actions.ts`), UI (`src/components/cycles`)
 * and assistant tools (`assistant-cycle-tools.ts`) all build on these types.
 *
 * Cycle data is health data: it belongs to the person, never to a space.
 * Every row is scoped by its owner's `userId`. Nobody else sees it unless the
 * owner shares it with them (`CycleShare`): view to read, edit to also add,
 * change and delete periods and day logs. Settings and sharing stay the
 * owner's alone.
 *
 * Days are calendar dates (`IsoDate`, "YYYY-MM-DD") with no time or zone;
 * "today" is worked out in the user's own time zone.
 */

/** A calendar day, "YYYY-MM-DD". */
export type IsoDate = string;

/** A calendar month, "YYYY-MM". */
export type IsoMonth = string;

export const FLOW_LEVELS = ["spotting", "light", "medium", "heavy"] as const;
export type FlowLevel = (typeof FLOW_LEVELS)[number];

export const SYMPTOMS = [
  "cramps",
  "headache",
  "bloating",
  "tender_breasts",
  "back_pain",
  "acne",
  "fatigue",
  "nausea",
  "cravings",
  "insomnia",
] as const;
export type Symptom = (typeof SYMPTOMS)[number];

export const MOODS = [
  "happy",
  "calm",
  "energetic",
  "sensitive",
  "sad",
  "anxious",
  "irritable",
] as const;
export type Mood = (typeof MOODS)[number];

export type CyclePhase =
  "period" | "follicular" | "fertile" | "ovulation" | "luteal";

/** Limits the actions, the tools and the settings form all enforce. */
export const CYCLE_LIMITS = {
  cycleLength: { min: 15, max: 60, default: 28 },
  periodLength: { min: 1, max: 15, default: 5 },
  lutealLength: { min: 8, max: 18, default: 14 },
  notesMax: 2000,
} as const;

/** One period: its first day and, once it has ended, its last. */
export type CyclePeriod = {
  id: string;
  /** Who last changed it, when that was someone the owner shares with. */
  updatedBy?: CyclePerson | null;
  startDate: IsoDate;
  /** Null while it is still going on. */
  endDate: IsoDate | null;
  notes: string;
};

/** What was logged on one day; a day with nothing logged has no row. */
export type CycleDayLog = {
  date: IsoDate;
  /** Who last changed it, when that was someone the owner shares with. */
  updatedBy?: CyclePerson | null;
  flow: FlowLevel | null;
  symptoms: Symptom[];
  mood: Mood | null;
  notes: string;
};

/** The user's typical lengths, used until there are enough cycles logged. */
export type CycleSettings = {
  cycleLength: number;
  periodLength: number;
  lutealLength: number;
  /** Owner only. Omitted from shared overviews. */
  moodCheckInsEnabled?: boolean;
  periodCheckInsEnabled?: boolean;
};

/** Send only edits so saving one field preserves changes from other devices. */
export function changedCycleSettings(
  initial: CycleSettings,
  draft: Required<CycleSettings>,
): Partial<CycleSettings> {
  const changes: Partial<CycleSettings> = {};
  for (const key of ["cycleLength", "periodLength", "lutealLength"] as const) {
    if (draft[key] !== initial[key]) changes[key] = draft[key];
  }
  for (const key of ["moodCheckInsEnabled", "periodCheckInsEnabled"] as const) {
    if (draft[key] !== (initial[key] ?? true)) changes[key] = draft[key];
  }
  return changes;
}

export type CyclePrediction = {
  /** The most likely first day of the next period. */
  nextPeriodStart: IsoDate;
  /** The likely range for that first day, from earliest to latest. */
  nextPeriodEarliest: IsoDate;
  nextPeriodLatest: IsoDate;
  nextPeriodEnd: IsoDate;
  ovulationDate: IsoDate;
  fertileStart: IsoDate;
  fertileEnd: IsoDate;
  /**
   * The cycle length the prediction uses: the recency-weighted mean of recent
   * cycles (following a clear trend), or the setting with too few.
   */
  averageCycleLength: number;
  averagePeriodLength: number;
  /** How many completed cycles the prediction comes from (at most 12). */
  basedOnCycles: number;
  /** Recent cycles clearly getting longer or shorter; null otherwise. */
  trend: "longer" | "shorter" | null;
  /**
   * low: under 2 cycles or a range of ±4 days or more; high: 4+ cycles and a
   * range of ±2 days or less; medium otherwise.
   */
  confidence: "low" | "medium" | "high";
};

/** A finished cycle: from one period's start to the next one's. */
export type CycleHistoryEntry = {
  startDate: IsoDate;
  /** Days until the next period started. */
  length: number;
  periodLength: number;
};

/** Everything the Cycle home page shows at a glance. */
export type CycleOverview = {
  today: IsoDate;
  /** Day 1 is the current period's first day; null with no periods. */
  cycleDay: number | null;
  phase: CyclePhase | null;
  /** Negative when the period is late. */
  daysUntilNextPeriod: number | null;
  /** The period going on today, if any. An open one counts only up to the
   * typical length, as predictions do. */
  activePeriod: CyclePeriod | null;
  /** A period with no last day yet that started by today, however long it
   * has run: the one "End period" ends. */
  openPeriod: CyclePeriod | null;
  prediction: CyclePrediction | null;
  settings: CycleSettings;
  todayLog: CycleDayLog | null;
  /** Newest first, at most 12. */
  history: CycleHistoryEntry[];
};

export type CycleCalendarDay = {
  date: IsoDate;
  /** Inside a logged period. */
  isPeriod: boolean;
  /** Inside the next predicted period (never on logged period days). */
  isPredictedPeriod: boolean;
  /**
   * Inside the likely range for the next period's first day, but not a
   * logged or predicted period day: it could start here.
   */
  isPossibleStart: boolean;
  isFertile: boolean;
  isOvulation: boolean;
  flow: FlowLevel | null;
  /** Something is logged that day (flow, symptoms, mood or notes). */
  hasLog: boolean;
  isToday: boolean;
};

export type CycleMonth = {
  month: IsoMonth;
  /** Every day of the month, in order. */
  days: CycleCalendarDay[];
};

/** Expected failures come back as `{ error }`, never thrown. */
export type CycleResult<T> = ({ ok: true } & T) | { error: string };

/** What a person the owner shares with may do. */
export type CycleAccess = "view" | "edit";

/** The signed-in user's role on one person's cycle data. */
export type CycleRole = "owner" | CycleAccess;

/** A Rewind user, as shown in sharing lists and "changed by" notes. */
export type CyclePerson = {
  id: string;
  name: string;
  email: string;
  image: string | null;
};

/** One share, as its owner sees it: who gets access, and what kind. */
export type CycleShare = {
  id: string;
  person: CyclePerson;
  access: CycleAccess;
  /** The owner sends this person a push when a period start or end is logged. */
  notify: boolean;
  /** The person turned those pushes off for themselves. */
  muted: boolean;
  /** ISO timestamp. */
  createdAt: string;
};

/** One share, as the person it is shared with sees it. */
export type SharedCycle = {
  id: string;
  owner: CyclePerson;
  access: CycleAccess;
  /** The owner turned on period start and end pushes for this person. */
  notify: boolean;
  /** This person turned those pushes off for themselves. */
  muted: boolean;
  createdAt: string;
};

/**
 * Whose cycle the signed-in user is looking at, and what they may do there.
 * Resolved from `?owner=<userId>` on the Cycle pages and from `ownerId` on
 * actions and tools; their own when left out.
 */
export type CycleViewer = {
  ownerId: string;
  owner: CyclePerson;
  role: CycleRole;
  /** role is "owner" or "edit". */
  canEdit: boolean;
};

/**
 * Whether the signed-in user sees the Cycle section, and whose cycle it opens
 * on. People whose account gender is male don't track a cycle of their own:
 * Cycle shows only when someone shares theirs, and opens on it. Everyone else
 * (female, non-binary, not set) tracks their own and opens on it.
 */
export type CycleHome = {
  /** False when the account gender is male. */
  ownTracking: boolean;
  /** Oldest share first, so the default stays put as shares are added. */
  sharedWithMe: SharedCycle[];
  /** Show Cycle in the nav: ownTracking, or anyone shares with them. */
  visible: boolean;
  /** Owner to open on: null for their own cycle (or when not visible). */
  defaultOwnerId: string | null;
};

/** How far back Cycle Insights looks: the last N finished cycles, or all. */
export const INSIGHTS_RANGES = [3, 6, 12, "all"] as const;
export type CycleInsightsRange = (typeof INSIGHTS_RANGES)[number];

/** Phases as Insights groups them: the fertile window joins ovulation. */
export const INSIGHT_PHASES = [
  "period",
  "follicular",
  "ovulation",
  "luteal",
] as const;
export type InsightPhase = (typeof INSIGHT_PHASES)[number];

/**
 * Patterns in one person's cycle over a range, for the Insights tab and
 * `get_cycle_insights`. Counts come with their denominators so shares can be
 * shown as "12 of 40 days".
 */
export type CycleInsights = {
  today: IsoDate;
  range: CycleInsightsRange;
  /** First day the range covers; null with no periods logged. */
  from: IsoDate | null;
  /** Finished cycles in range, oldest first. */
  cycles: {
    startDate: IsoDate;
    length: number;
    periodLength: number;
    /** False for cycles outside 15–60 days, left out of the averages. */
    included: boolean;
  }[];
  summary: {
    cyclesTracked: number;
    averageCycle: number | null;
    minCycle: number | null;
    maxCycle: number | null;
    averagePeriod: number | null;
    /** Null with fewer than 3 usable cycles. */
    regularity: {
      level: "regular" | "somewhat_irregular" | "irregular";
      /** Longest minus shortest usable cycle, in days. */
      spread: number;
    } | null;
    /** Past predictions that landed within 2 days; null with fewer than 2. */
    predictions: { hits: number; total: number } | null;
  };
  /** Days in range with anything logged. */
  loggedDays: number;
  /** Days with at least one symptom, and each symptom's count, most first. */
  symptoms: { days: number; items: { symptom: Symptom; days: number }[] };
  /** Per phase: days with a symptom, and each symptom's count. */
  symptomsByPhase: {
    phase: InsightPhase;
    days: number;
    counts: Record<Symptom, number>;
  }[];
  /** Per phase: days with a mood, and each mood's count. */
  moodByPhase: {
    phase: InsightPhase;
    days: number;
    counts: Record<Mood, number>;
  }[];
  /** Average flow (spotting 1 … heavy 4) on each day of a period. */
  flowByDay: { day: number; average: number; days: number }[];
};
