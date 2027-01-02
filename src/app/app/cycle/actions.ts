"use server";

import { refresh, revalidatePath } from "next/cache";
import { RedirectType, redirect } from "next/navigation";
import { z } from "zod";
import { isIsoDate, isIsoMonth } from "@/lib/cycle-predict";
import {
  getCycleHome,
  removeCycleShare,
  requireCycleAccess,
  setCycleShareMuted,
  shareCycle,
  updateCycleShare,
} from "@/lib/cycle-shares";
import {
  CYCLE_LIMITS,
  type CycleAccess,
  type CycleMonth,
  type CyclePeriod,
  type CycleResult,
  type CycleShare,
  FLOW_LEVELS,
  MOODS,
  type SharedCycle,
  SYMPTOMS,
} from "@/lib/cycle-types";
import {
  addPeriod,
  editPeriod,
  endPeriod,
  getCycleMonth,
  removePeriod,
  restorePeriod,
  saveCycleSettings,
  saveDayLog,
} from "@/lib/cycles";
import { getCurrentSession, getCurrentUser } from "@/lib/session";
import { updateTimeZone } from "@/lib/time-zone";

// Cycle data is private health data, whichever space is open: actions work on
// the signed-in user's own rows, or on another owner's when `ownerId` names
// someone who shared their cycle (checked first with `requireCycleAccess`).
// Settings and sharing stay with the owner.

const ownerSchema = z.string().max(100).optional();
const accessSchema = z.enum(["view", "edit"]);
const idSchema = z.string().min(1).max(100);
const dateSchema = z.string().refine(isIsoDate, "That isn't a real day.");
const monthSchema = z.string().refine(isIsoMonth, "That isn't a real month.");
const notesSchema = z.string().max(CYCLE_LIMITS.notesMax);

const lengthSchema = (key: "cycleLength" | "periodLength" | "lutealLength") =>
  z.number().int().min(CYCLE_LIMITS[key].min).max(CYCLE_LIMITS[key].max);

const addSchema = z.object({
  startDate: dateSchema,
  endDate: dateSchema.nullable().optional(),
  notes: notesSchema.optional(),
});

const editSchema = z.object({
  startDate: dateSchema.optional(),
  endDate: dateSchema.nullable().optional(),
  notes: notesSchema.optional(),
});

const periodSchema = z.object({
  id: idSchema,
  startDate: dateSchema,
  endDate: dateSchema.nullable(),
  notes: notesSchema,
});

const dayLogSchema = z.object({
  flow: z.enum(FLOW_LEVELS).nullable().optional(),
  symptoms: z
    .array(z.enum(SYMPTOMS))
    .max(SYMPTOMS.length * 2)
    .optional(),
  mood: z.enum(MOODS).nullable().optional(),
  notes: notesSchema.optional(),
});

const settingsSchema = z.object({
  moodCheckInsEnabled: z.boolean().optional(),
  periodCheckInsEnabled: z.boolean().optional(),
  cycleLength: lengthSchema("cycleLength").optional(),
  periodLength: lengthSchema("periodLength").optional(),
  lutealLength: lengthSchema("lutealLength").optional(),
});

/** Bad input comes back as `{ error }`, like the lib's own failures. */
function invalid(error: z.ZodError): { error: string } {
  return { error: error.issues[0]?.message ?? "That isn't valid." };
}

/** Refreshes the page after a change that went through. */
function done<T extends CycleResult<object>>(result: T): T {
  if (!("error" in result)) refresh();
  return result;
}

/**
 * Signs the user in and checks they may read or write `ownerId`'s cycle
 * (their own when left out). Bad input and refusals come back as `{ error }`.
 */
async function enter(ownerId: string | undefined, need: "read" | "write") {
  const user = await getCurrentUser();
  const parsedOwner = ownerSchema.safeParse(ownerId);
  if (!parsedOwner.success) return invalid(parsedOwner.error);
  const access = await requireCycleAccess(user.id, parsedOwner.data, need);
  if ("error" in access) return access;
  return { actorId: user.id, ownerId: access.viewer.ownerId };
}

/** Logs a period (still going when `endDate` is left out). */
export async function addPeriodAction(
  input: z.input<typeof addSchema>,
  ownerId?: string,
): Promise<CycleResult<{ period: CyclePeriod }>> {
  const who = await enter(ownerId, "write");
  if ("error" in who) return who;
  const parsed = addSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  return done(
    await addPeriod(who.ownerId, parsed.data, { actorId: who.actorId }),
  );
}

/** Changes a period's days or notes; `endDate: null` reopens it. */
export async function editPeriodAction(
  id: string,
  patch: z.input<typeof editSchema>,
  ownerId?: string,
): Promise<CycleResult<{ period: CyclePeriod }>> {
  const who = await enter(ownerId, "write");
  if ("error" in who) return who;
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return invalid(parsedId.error);
  const parsed = editSchema.safeParse(patch);
  if (!parsed.success) return invalid(parsed.error);
  return done(
    await editPeriod(who.ownerId, parsedId.data, parsed.data, {
      actorId: who.actorId,
    }),
  );
}

/** Marks the period as over on `endDate`. */
export async function endPeriodAction(
  id: string,
  endDate: string,
  ownerId?: string,
): Promise<CycleResult<{ period: CyclePeriod }>> {
  const who = await enter(ownerId, "write");
  if ("error" in who) return who;
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return invalid(parsedId.error);
  const parsedEnd = dateSchema.safeParse(endDate);
  if (!parsedEnd.success) return invalid(parsedEnd.error);
  return done(
    await endPeriod(who.ownerId, parsedId.data, parsedEnd.data, {
      actorId: who.actorId,
    }),
  );
}

/** Deletes a period; the result holds it so the caller can offer undo. */
export async function removePeriodAction(
  id: string,
  ownerId?: string,
): Promise<CycleResult<{ period: CyclePeriod }>> {
  const who = await enter(ownerId, "write");
  if ("error" in who) return who;
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return invalid(parsedId.error);
  return done(
    await removePeriod(who.ownerId, parsedId.data, { actorId: who.actorId }),
  );
}

/** Undo of a delete: puts the period back with its own id. */
export async function restorePeriodAction(
  period: CyclePeriod,
  ownerId?: string,
): Promise<CycleResult<{ period: CyclePeriod }>> {
  const who = await enter(ownerId, "write");
  if ("error" in who) return who;
  const parsed = periodSchema.safeParse(period);
  if (!parsed.success) return invalid(parsed.error);
  return done(
    await restorePeriod(who.ownerId, parsed.data, { actorId: who.actorId }),
  );
}

/** Logs flow, symptoms, mood or notes for a day; an emptied day is deleted. */
export async function saveDayLogAction(
  date: string,
  patch: z.input<typeof dayLogSchema>,
  ownerId?: string,
) {
  const who = await enter(ownerId, "write");
  if ("error" in who) return who;
  const parsedDate = dateSchema.safeParse(date);
  if (!parsedDate.success) return invalid(parsedDate.error);
  const parsed = dayLogSchema.safeParse(patch);
  if (!parsed.success) return invalid(parsed.error);
  return done(
    await saveDayLog(who.ownerId, parsedDate.data, parsed.data, {
      actorId: who.actorId,
    }),
  );
}

/** Refresh today's date when this device changes the signed-in user's zone. */
export async function syncCycleTimeZone(zone: string) {
  const { user, session } = await getCurrentSession();
  if (!session.impersonatedBy && (await updateTimeZone(user.id, zone)))
    refresh();
}

/** Saves lengths and check-in preferences; owner only, never on a shared cycle. */
export async function saveCycleSettingsAction(
  settings: z.input<typeof settingsSchema>,
) {
  const user = await getCurrentUser();
  if (!(await getCycleHome(user.id)).ownTracking)
    return { error: "Cycle settings are unavailable for this account." };
  const parsed = settingsSchema.safeParse(settings);
  if (!parsed.success) return invalid(parsed.error);
  return done(await saveCycleSettings(user.id, parsed.data));
}

/** One month of the calendar, for paging; a read, so no refresh. */
export async function getCycleMonthAction(
  month: string,
  ownerId?: string,
): Promise<CycleMonth> {
  const who = await enter(ownerId, "read");
  if ("error" in who) throw new Error(who.error);
  return getCycleMonth(who.ownerId, monthSchema.parse(month));
}

/** Shares the user's own cycle with a Rewind user by email. */
export async function shareCycleAction(
  email: string,
  access: CycleAccess,
  notify?: boolean,
): Promise<CycleResult<{ share: CycleShare }>> {
  const user = await getCurrentUser();
  const parsedEmail = z.string().max(320).safeParse(email);
  if (!parsedEmail.success) return invalid(parsedEmail.error);
  const parsedAccess = accessSchema.safeParse(access);
  if (!parsedAccess.success) return invalid(parsedAccess.error);
  const parsedNotify = z.boolean().optional().safeParse(notify);
  if (!parsedNotify.success) return invalid(parsedNotify.error);
  return done(
    await shareCycle(user.id, parsedEmail.data, parsedAccess.data, {
      notify: parsedNotify.data,
    }),
  );
}

const sharePatchSchema = z
  .object({ access: accessSchema.optional(), notify: z.boolean().optional() })
  .refine(
    (p) => p.access !== undefined || p.notify !== undefined,
    "Nothing to change.",
  );

/** Changes what a person the user shares with may do, or whether they are pushed. */
export async function updateCycleShareAction(
  shareId: string,
  patch: { access?: CycleAccess; notify?: boolean },
): Promise<CycleResult<{ share: CycleShare }>> {
  const user = await getCurrentUser();
  const parsedId = idSchema.safeParse(shareId);
  if (!parsedId.success) return invalid(parsedId.error);
  const parsed = sharePatchSchema.safeParse(patch);
  if (!parsed.success) return invalid(parsed.error);
  return done(await updateCycleShare(user.id, parsedId.data, parsed.data));
}

/** The person a cycle is shared with turns its pushes off or on for themselves. */
export async function setCycleShareMutedAction(
  shareId: string,
  muted: boolean,
): Promise<CycleResult<{ share: SharedCycle }>> {
  const user = await getCurrentUser();
  const parsedId = idSchema.safeParse(shareId);
  if (!parsedId.success) return invalid(parsedId.error);
  const parsedMuted = z.boolean().safeParse(muted);
  if (!parsedMuted.success) return invalid(parsedMuted.error);
  return done(
    await setCycleShareMuted(user.id, parsedId.data, parsedMuted.data),
  );
}

/** Stops a share: the owner revokes it, or the person it is shared with leaves. */
/**
 * Leaves a cycle shared with you from its own page, then goes to Cycle. It
 * navigates from here rather than refreshing: a refresh would re-render the
 * page just left, which now 404s. The whole /app tree is revalidated so the
 * nav drops Cycle when that was the last cycle shared with you.
 */
export async function leaveCycleShareAction(
  shareId: string,
): Promise<{ error: string }> {
  const user = await getCurrentUser();
  const parsedId = idSchema.safeParse(shareId);
  if (!parsedId.success) return invalid(parsedId.error);
  const result = await removeCycleShare(user.id, parsedId.data);
  if ("error" in result) return result;
  revalidatePath("/app", "layout");
  redirect("/app/cycle", RedirectType.replace);
}

export async function removeCycleShareAction(
  shareId: string,
): Promise<CycleResult<{ id: string }>> {
  const user = await getCurrentUser();
  const parsedId = idSchema.safeParse(shareId);
  if (!parsedId.success) return invalid(parsedId.error);
  return done(await removeCycleShare(user.id, parsedId.data));
}
