import { eq } from "drizzle-orm";
import { db } from "@/db";
import { user } from "@/db/schema";

export function isValidZone(zone: string | null | undefined): zone is string {
  if (typeof zone !== "string" || !zone || zone.length > 100) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** `userZone` if it is a valid IANA zone, else `fallback`, else `"UTC"`. */
export function resolveTimeZone(
  userZone: string | null,
  fallback?: string,
): string {
  if (isValidZone(userZone)) return userZone;
  if (isValidZone(fallback)) return fallback;
  return "UTC";
}

/**
 * The zone to save for a user: `incoming` when it is a valid IANA zone that
 * differs from the `current` one, else null (nothing to write).
 */
export function nextTimeZone(
  current: string | null,
  incoming: string | null | undefined,
): string | null {
  return isValidZone(incoming) && incoming !== current ? incoming : null;
}

/** Follow the latest device used for Cycle, push registration or reminders. */
export async function updateTimeZone(userId: string, zone: string) {
  if (!isValidZone(zone)) return false;
  const [row] = await db
    .select({ timeZone: user.timeZone })
    .from(user)
    .where(eq(user.id, userId));
  const next = nextTimeZone(row?.timeZone ?? null, zone);
  if (!next) return false;
  await db.update(user).set({ timeZone: next }).where(eq(user.id, userId));
  return true;
}
