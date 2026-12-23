import { eq } from "drizzle-orm";
import { db } from "@/db";
import { reminderSettings } from "@/db/schema";
import {
  DEFAULT_REVIEW_DAYS,
  REVIEW_PRESETS,
  type ReviewSet,
  reviewDaysSchema,
  reviewSetsSchema,
} from "@/lib/reminder-repeat";

export type ReminderSettings = {
  /** The gaps a new revision gets, in days after its first time. */
  reviewDays: number[];
  /** Checking a review off plans the later ones from that day. */
  reviewFromDone: boolean;
  /** Named review sets to switch to in one tap; the app's until edited. */
  reviewSets: ReviewSet[];
};

/** The user's revision defaults, or the app's when they set none. */
export async function getReminderSettings(
  userId: string,
): Promise<ReminderSettings> {
  const [row] = await db
    .select()
    .from(reminderSettings)
    .where(eq(reminderSettings.userId, userId))
    .limit(1);
  const days = reviewDaysSchema.safeParse(row?.reviewDays);
  // No saved list yet means the app's sets; an empty one means none.
  const sets = reviewSetsSchema.safeParse(row?.reviewSets ?? REVIEW_PRESETS);
  return {
    reviewDays: days.success ? days.data : DEFAULT_REVIEW_DAYS,
    reviewFromDone: row?.reviewFromDone ?? true,
    reviewSets: sets.success ? sets.data : REVIEW_PRESETS,
  };
}

/** Saves what changed; undefined leaves a setting as it is. */
export async function saveReminderSettings(
  userId: string,
  changes: Partial<ReminderSettings>,
): Promise<ReminderSettings> {
  const set = {
    ...(changes.reviewDays
      ? { reviewDays: reviewDaysSchema.parse(changes.reviewDays) }
      : {}),
    ...(changes.reviewFromDone !== undefined
      ? { reviewFromDone: changes.reviewFromDone }
      : {}),
    ...(changes.reviewSets
      ? { reviewSets: reviewSetsSchema.parse(changes.reviewSets) }
      : {}),
  };
  if (Object.keys(set).length > 0) {
    await db
      .insert(reminderSettings)
      .values({ userId, ...set })
      .onConflictDoUpdate({ target: reminderSettings.userId, set });
  }
  return getReminderSettings(userId);
}
