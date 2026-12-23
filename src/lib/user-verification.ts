import { eq } from "drizzle-orm";
import { db } from "@/db";
import { session, user } from "@/db/schema";

/** Error code (and Google `?error=`) for an account whose email isn't verified. */
export const ACCOUNT_UNVERIFIED = "account_unverified";

export const ACCOUNT_UNVERIFIED_MESSAGE =
  "Your account isn't verified yet. Use the link we emailed you, or ask an admin to verify it.";

/**
 * Whether this user may use the app right now (sessions, MCP, agents). It's
 * Better Auth's `emailVerified`: set by the emailed link, Google, or an admin.
 */
export async function userIsVerified(userId: string) {
  const [row] = await db
    .select({ verified: user.emailVerified })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  return row?.verified === true;
}

export const ACCOUNT_BANNED_MESSAGE =
  "This account is banned. Ask an admin if you think that's a mistake.";

/**
 * Why this user can't use workspace tools right now, or null if they can:
 * unverified, or banned (a ban past `banExpires` no longer counts). MCP
 * tokens and agent grants outlive sessions, so a ban, which only ends
 * sessions, has to be checked again here.
 */
export async function workspaceAccessError(
  userId: string,
): Promise<string | null> {
  const [row] = await db
    .select({
      verified: user.emailVerified,
      banned: user.banned,
      banExpires: user.banExpires,
    })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  if (row?.verified !== true) return ACCOUNT_UNVERIFIED_MESSAGE;
  if (row.banned && (!row.banExpires || row.banExpires > new Date())) {
    return ACCOUNT_BANNED_MESSAGE;
  }
  return null;
}

/**
 * Sets a user's verification. Unverifying signs them out everywhere, since
 * new sessions are refused but existing ones would otherwise live on.
 */
export async function setUserVerified(userId: string, verified: boolean) {
  const [row] = await db
    .update(user)
    .set({ emailVerified: verified })
    .where(eq(user.id, userId))
    .returning({ id: user.id });
  if (!row) return { error: "No user with that id." };
  if (!verified) {
    await db.delete(session).where(eq(session.userId, userId));
  }
  return { id: row.id, verified };
}
