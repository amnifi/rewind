import { and, eq, gt, inArray, isNotNull, lt, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { member, userPresence } from "@/db/schema";
import { isOnline, ONLINE_WINDOW_MS, type Presence } from "@/lib/presence-time";
import { hasRole } from "@/lib/roles";

/** Beats closer together than this don't write, so many tabs cost one row. */
const WRITE_EVERY_MS = 30 * 1000;

/** Marks the user as here now. */
export async function touchPresence(userId: string) {
  const now = new Date();
  const stale = new Date(now.getTime() - WRITE_EVERY_MS);
  await db
    .insert(userPresence)
    .values({ userId, lastSeenAt: now })
    .onConflictDoUpdate({
      target: userPresence.userId,
      set: { lastSeenAt: now },
      setWhere: or(
        sql`${userPresence.lastSeenAt} is null`,
        lt(userPresence.lastSeenAt, stale),
      ),
    });
}

export async function getShowOnline(userId: string) {
  const [row] = await db
    .select({ showOnline: userPresence.showOnline })
    .from(userPresence)
    .where(eq(userPresence.userId, userId))
    .limit(1);
  return row?.showOnline ?? true;
}

export async function setShowOnline(userId: string, showOnline: boolean) {
  await db
    .insert(userPresence)
    .values({ userId, showOnline })
    .onConflictDoUpdate({ target: userPresence.userId, set: { showOnline } });
}

/**
 * Presence for these users, keyed by id. `admin` sees everyone; anyone else
 * gets nothing for people who turned "Show when I'm online" off.
 */
export async function presenceFor(
  userIds: string[],
  { admin = false }: { admin?: boolean } = {},
): Promise<Record<string, Presence>> {
  const ids = [...new Set(userIds)];
  if (ids.length === 0) return {};
  const rows = await db
    .select()
    .from(userPresence)
    .where(inArray(userPresence.userId, ids));
  const byId = new Map(rows.map((row) => [row.userId, row]));
  const now = Date.now();
  return Object.fromEntries(
    ids.map((id) => {
      const row = byId.get(id);
      const showOnline = row?.showOnline ?? true;
      const lastSeenAt = admin || showOnline ? (row?.lastSeenAt ?? null) : null;
      return [
        id,
        {
          lastSeenAt: lastSeenAt?.toISOString() ?? null,
          online: isOnline(lastSeenAt, now),
          showOnline,
        },
      ];
    }),
  );
}

/**
 * Presence for everyone in an organization, as `viewer` may see it; null
 * when the viewer isn't a member. Server admins see past hidden statuses.
 */
export async function teamPresence(
  organizationId: string,
  viewer: { id: string; role?: string | null },
) {
  const rows = await db
    .select({ userId: member.userId })
    .from(member)
    .where(eq(member.organizationId, organizationId));
  const userIds = rows.map((row) => row.userId);
  if (!userIds.includes(viewer.id)) return null;
  return presenceFor(userIds, { admin: hasRole(viewer.role, "admin") });
}

/** People online now and seen in the last week, for the admin dashboard. */
export async function presenceCounts(now = Date.now()) {
  const [row] = await db
    .select({
      online:
        sql<number>`count(*) filter (where ${userPresence.lastSeenAt} > ${new Date(now - ONLINE_WINDOW_MS)})`.mapWith(
          Number,
        ),
      week: sql<number>`count(*)`.mapWith(Number),
    })
    .from(userPresence)
    .where(
      and(
        isNotNull(userPresence.lastSeenAt),
        gt(userPresence.lastSeenAt, new Date(now - 7 * 24 * 60 * 60 * 1000)),
      ),
    );
  return { online: row?.online ?? 0, week: row?.week ?? 0 };
}
