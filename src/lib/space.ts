import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { member, organization } from "@/db/schema";
import { getCurrentSession } from "@/lib/session";

export type Space = { id: string; name: string } | null;

/**
 * The signed-in user's active team, or null for Personal. A stale
 * `activeOrganizationId` (membership since removed) reads as Personal.
 */
export async function getActiveSpace(): Promise<Space> {
  const { session, user } = await getCurrentSession();
  const id = session.activeOrganizationId;
  if (!id) return null;
  const [row] = await db
    .select({ id: organization.id, name: organization.name })
    .from(member)
    .innerJoin(organization, eq(organization.id, member.organizationId))
    .where(and(eq(member.organizationId, id), eq(member.userId, user.id)))
    .limit(1);
  return row ?? null;
}

/** The teams a user belongs to, oldest membership first, with their role. */
export async function listTeams(userId: string) {
  return db
    .select({
      id: organization.id,
      name: organization.name,
      role: member.role,
    })
    .from(member)
    .innerJoin(organization, eq(organization.id, member.organizationId))
    .where(eq(member.userId, userId))
    .orderBy(asc(member.createdAt));
}
