import { and, asc, desc, eq, sql } from "drizzle-orm";
import { cache } from "react";
import { z } from "zod";
import { db } from "@/db";
import { cycleShare, user } from "@/db/schema";
import type {
  CycleAccess,
  CycleHome,
  CyclePerson,
  CycleResult,
  CycleRole,
  CycleShare,
  CycleViewer,
  SharedCycle,
} from "@/lib/cycle-types";
import { queueMail } from "@/lib/email";
import { isGender } from "@/lib/gender";

/**
 * Sharing of the Cycle module: who may see or edit whose cycle. Rows never
 * move, so the data functions in `cycles.ts` keep taking the owner's id;
 * callers check access here first (`requireCycleAccess`). Expected failures
 * come back as `{ error }`, never thrown.
 */

const NOT_FOUND = "Cycle not found";

const accessSchema = z.enum(["view", "edit"]);
const emailSchema = z.string().trim().max(320).pipe(z.email());

/** The person's role may add, change and delete periods and day logs. */
export const canEditRole = (role: CycleRole): boolean =>
  role === "owner" || role === "edit";

/** Whether `role` is enough for what is needed; the refusal otherwise. */
export function checkCycleNeed(
  role: CycleRole,
  need: "read" | "write",
): { error: string } | null {
  if (need === "write" && !canEditRole(role)) {
    return { error: "You can only view this cycle" };
  }
  return null;
}

type PersonRow = Pick<
  typeof user.$inferSelect,
  "id" | "name" | "email" | "image"
>;

export const toCyclePerson = (row: PersonRow): CyclePerson => ({
  id: row.id,
  name: row.name,
  email: row.email,
  image: row.image ?? null,
});

const personColumns = {
  id: user.id,
  name: user.name,
  email: user.email,
  image: user.image,
};

async function loadPerson(id: string): Promise<CyclePerson | null> {
  const [row] = await db
    .select(personColumns)
    .from(user)
    .where(eq(user.id, id))
    .limit(1);
  return row ? toCyclePerson(row) : null;
}

/**
 * Whose cycle `actorId` is looking at and what they may do there. Their own
 * when `ownerId` is empty or theirs; otherwise the share decides. Null: no
 * access (also when the owner does not exist).
 */
export async function resolveCycleViewer(
  actorId: string,
  ownerId?: string | null,
): Promise<CycleViewer | null> {
  if (!ownerId || ownerId === actorId) {
    const owner = await loadPerson(actorId);
    return owner
      ? { ownerId: actorId, owner, role: "owner", canEdit: true }
      : null;
  }
  const [row] = await db
    .select({ access: cycleShare.access, owner: personColumns })
    .from(cycleShare)
    .innerJoin(user, eq(cycleShare.ownerId, user.id))
    .where(
      and(eq(cycleShare.ownerId, ownerId), eq(cycleShare.granteeId, actorId)),
    )
    .limit(1);
  if (!row) return null;
  return {
    ownerId,
    owner: toCyclePerson(row.owner),
    role: row.access,
    canEdit: canEditRole(row.access),
  };
}

/** Resolves the viewer and checks it is enough for `need`. */
export async function requireCycleAccess(
  actorId: string,
  ownerId: string | null | undefined,
  need: "read" | "write",
): Promise<CycleResult<{ viewer: CycleViewer }>> {
  const viewer = await resolveCycleViewer(actorId, ownerId);
  // Same answer for no share and no such user, so accounts can't be probed.
  if (!viewer) return { error: NOT_FOUND };
  const refusal = checkCycleNeed(viewer.role, need);
  if (refusal) return refusal;
  return { ok: true, viewer };
}

type ShareRow = typeof cycleShare.$inferSelect;

const toShare = (row: ShareRow, person: CyclePerson): CycleShare => ({
  id: row.id,
  person,
  access: row.access,
  notify: row.notify,
  muted: row.muted,
  createdAt: row.createdAt.toISOString(),
});

/** The people the owner shares with, newest first. */
export async function listCycleShares(ownerId: string): Promise<CycleShare[]> {
  const rows = await db
    .select({ share: cycleShare, person: personColumns })
    .from(cycleShare)
    .innerJoin(user, eq(cycleShare.granteeId, user.id))
    .where(eq(cycleShare.ownerId, ownerId))
    .orderBy(desc(cycleShare.createdAt), asc(user.name));
  return rows.map((r) => toShare(r.share, toCyclePerson(r.person)));
}

/**
 * The people who share their cycle with `granteeId`, oldest share first, so
 * the default owner of someone who tracks none of their own stays put as
 * more shares arrive.
 */
export async function listSharedWithMe(
  granteeId: string,
): Promise<SharedCycle[]> {
  const rows = await db
    .select({ share: cycleShare, owner: personColumns })
    .from(cycleShare)
    .innerJoin(user, eq(cycleShare.ownerId, user.id))
    .where(eq(cycleShare.granteeId, granteeId))
    .orderBy(asc(cycleShare.createdAt), asc(user.name), asc(cycleShare.id));
  return rows.map((r) => ({
    id: r.share.id,
    owner: toCyclePerson(r.owner),
    access: r.share.access,
    notify: r.share.notify,
    muted: r.share.muted,
    createdAt: r.share.createdAt.toISOString(),
  }));
}

/**
 * Pure rule for Cycle by account gender: only a male account doesn't track a
 * cycle of its own (not set and non-binary behave like female). `sharedWithMe`
 * must already be oldest first.
 */
export function decideCycleHome(
  gender: unknown,
  sharedWithMe: SharedCycle[],
): CycleHome {
  const ownTracking = !(isGender(gender) && gender === "male");
  return {
    ownTracking,
    sharedWithMe,
    visible: ownTracking || sharedWithMe.length > 0,
    defaultOwnerId: ownTracking ? null : (sharedWithMe[0]?.owner.id ?? null),
  };
}

/**
 * What Cycle shows `userId`: whether they track their own, whose cycles are
 * shared with them and where to open. Memoized per request (React `cache`),
 * since the app shell and the page both ask.
 */
export const getCycleHome = cache(
  async (userId: string): Promise<CycleHome> => {
    const [[row], sharedWithMe] = await Promise.all([
      db
        .select({ gender: user.gender })
        .from(user)
        .where(eq(user.id, userId))
        .limit(1),
      listSharedWithMe(userId),
    ]);
    return decideCycleHome(row?.gender ?? null, sharedWithMe);
  },
);

// Same source as the invitation mail in `auth.ts`.
const baseURL = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";

/** Tells the grantee; a failure here never reaches the share. */
function notifyShared(owner: CyclePerson, grantee: CyclePerson) {
  try {
    const link = `${baseURL}/app/cycle?owner=${encodeURIComponent(owner.id)}`;
    queueMail({
      to: grantee.email,
      subject: `${owner.name} shared their cycle with you`,
      text: `${owner.name} (${owner.email}) shared their cycle with you on Rewind.\n\nOpen it: ${link}`,
    });
  } catch (error) {
    console.error("[cycle-shares] could not queue the share mail", error);
  }
}

/**
 * Shares the owner's whole cycle with the Rewind user at `email`. When it is
 * already shared with them, the access is updated instead (and `notify` only
 * when given). A new share also emails the grantee. `notify` defaults to
 * false here; the share form is what offers it checked.
 */
export async function shareCycle(
  ownerId: string,
  email: string,
  access: CycleAccess,
  opts?: { notify?: boolean },
): Promise<CycleResult<{ share: CycleShare }>> {
  const parsedAccess = accessSchema.safeParse(access);
  if (!parsedAccess.success) return { error: "Access must be view or edit." };
  const parsedEmail = emailSchema.safeParse(email);
  if (!parsedEmail.success) return { error: "Enter a valid email address." };

  const [found] = await db
    .select(personColumns)
    .from(user)
    .where(sql`lower(${user.email}) = ${parsedEmail.data.toLowerCase()}`)
    .limit(1);
  if (!found) return { error: "No Rewind account uses that email" };
  if (found.id === ownerId) return { error: "That's you" };
  const grantee = toCyclePerson(found);

  const [existing] = await db
    .select()
    .from(cycleShare)
    .where(
      and(
        eq(cycleShare.ownerId, ownerId),
        eq(cycleShare.granteeId, grantee.id),
      ),
    )
    .limit(1);
  if (existing) {
    const [row] = await db
      .update(cycleShare)
      .set({
        access: parsedAccess.data,
        ...(opts?.notify === undefined ? {} : { notify: opts.notify }),
      })
      .where(eq(cycleShare.id, existing.id))
      .returning();
    return { ok: true, share: toShare(row, grantee) };
  }

  const [row] = await db
    .insert(cycleShare)
    .values({
      ownerId,
      granteeId: grantee.id,
      access: parsedAccess.data,
      notify: opts?.notify ?? false,
    })
    .returning();
  const owner = await loadPerson(ownerId);
  if (owner) notifyShared(owner, grantee);
  return { ok: true, share: toShare(row, grantee) };
}

/** Changes the access and/or the notify setting of one of the owner's shares. */
export async function updateCycleShare(
  ownerId: string,
  shareId: string,
  patch: { access?: CycleAccess; notify?: boolean },
): Promise<CycleResult<{ share: CycleShare }>> {
  const set: Partial<Pick<ShareRow, "access" | "notify">> = {};
  if (patch.access !== undefined) {
    const parsedAccess = accessSchema.safeParse(patch.access);
    if (!parsedAccess.success) return { error: "Access must be view or edit." };
    set.access = parsedAccess.data;
  }
  if (patch.notify !== undefined) {
    if (typeof patch.notify !== "boolean") {
      return { error: "Notify must be on or off." };
    }
    set.notify = patch.notify;
  }
  if (Object.keys(set).length === 0) return { error: "Nothing to change." };
  const [row] = await db
    .update(cycleShare)
    .set(set)
    .where(and(eq(cycleShare.id, shareId), eq(cycleShare.ownerId, ownerId)))
    .returning();
  if (!row) return { error: "Share not found" };
  const person = await loadPerson(row.granteeId);
  if (!person) return { error: "Share not found" };
  return { ok: true, share: toShare(row, person) };
}

/** The person a cycle is shared with turns its pushes off (or on) for themselves. */
export async function setCycleShareMuted(
  granteeId: string,
  shareId: string,
  muted: boolean,
): Promise<CycleResult<{ share: SharedCycle }>> {
  if (typeof muted !== "boolean") return { error: "Muted must be on or off." };
  const [row] = await db
    .update(cycleShare)
    .set({ muted })
    .where(and(eq(cycleShare.id, shareId), eq(cycleShare.granteeId, granteeId)))
    .returning();
  if (!row) return { error: "Share not found" };
  const owner = await loadPerson(row.ownerId);
  if (!owner) return { error: "Share not found" };
  return {
    ok: true,
    share: {
      id: row.id,
      owner,
      access: row.access,
      notify: row.notify,
      muted: row.muted,
      createdAt: row.createdAt.toISOString(),
    },
  };
}

/**
 * Who to push about a period event by `actorId` on `ownerId`'s cycle: the
 * grantees with `notify && !muted`, plus the owner when someone else acted.
 * Never the actor, no duplicates.
 */
export function mergeNotifyRecipients(
  granteeIds: readonly string[],
  ownerId: string,
  actorId: string,
): string[] {
  const ids = actorId === ownerId ? [...granteeIds] : [...granteeIds, ownerId];
  return [...new Set(ids)].filter((id) => id !== actorId);
}

export async function cycleNotifyRecipients(
  ownerId: string,
  actorId: string,
): Promise<string[]> {
  const rows = await db
    .select({ granteeId: cycleShare.granteeId })
    .from(cycleShare)
    .where(
      and(
        eq(cycleShare.ownerId, ownerId),
        eq(cycleShare.notify, true),
        eq(cycleShare.muted, false),
      ),
    );
  return mergeNotifyRecipients(
    rows.map((r) => r.granteeId),
    ownerId,
    actorId,
  );
}

/** Ends a share: the owner revokes it, or the person it is shared with leaves. */
export async function removeCycleShare(
  actorId: string,
  shareId: string,
): Promise<CycleResult<{ id: string }>> {
  const [row] = await db
    .select()
    .from(cycleShare)
    .where(eq(cycleShare.id, shareId))
    .limit(1);
  if (!row || (row.ownerId !== actorId && row.granteeId !== actorId)) {
    return { error: "Share not found" };
  }
  await db.delete(cycleShare).where(eq(cycleShare.id, shareId));
  return { ok: true, id: shareId };
}
