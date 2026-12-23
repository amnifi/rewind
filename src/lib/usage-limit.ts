import { Redis } from "ioredis";
import { queuePrefix, redisConnection } from "@/lib/queue";

/**
 * Server-only: how often one person may do the things that cost the server
 * or other people something. Far above normal use; they stop a runaway
 * script or a stolen account. Counted in Redis when `REDIS_URL` is set, so
 * every instance shares them, else in this process.
 */

const HOUR = 60 * 60;

export const USAGE_LIMITS = {
  assistant: { max: 120, seconds: HOUR, what: "assistant messages" },
  aiEdit: { max: 200, seconds: HOUR, what: "AI edits" },
  autocomplete: { max: 2000, seconds: HOUR, what: "suggestions" },
  web: { max: 200, seconds: HOUR, what: "web searches" },
  tools: { max: 3000, seconds: HOUR, what: "tool calls" },
  upload: { max: 200, seconds: HOUR, what: "uploads" },
  invite: { max: 30, seconds: 24 * HOUR, what: "invitations" },
} as const;

export type UsageLimit = keyof typeof USAGE_LIMITS;

const globalForUsage = globalThis as unknown as { usageRedis?: Redis };

function redis() {
  globalForUsage.usageRedis ??= new Redis({
    ...redisConnection(),
    // A limit is never worth holding a request up for.
    maxRetriesPerRequest: 1,
    commandTimeout: 1500,
  }).on("error", () => {});
  return globalForUsage.usageRedis;
}

const local = new Map<string, { count: number; until: number }>();

function countLocally(key: string, seconds: number, now: number) {
  if (local.size > 5000) {
    for (const [old, entry] of local) {
      if (entry.until <= now) local.delete(old);
    }
  }
  const entry = local.get(key);
  if (!entry || entry.until <= now) {
    local.set(key, { count: 1, until: now + seconds * 1000 });
    return 1;
  }
  entry.count += 1;
  return entry.count;
}

async function count(key: string, seconds: number) {
  if (!process.env.REDIS_URL) return countLocally(key, seconds, Date.now());
  try {
    const window = Math.floor(Date.now() / 1000 / seconds);
    const full = `${queuePrefix}:usage:${key}:${window}`;
    const replies = await redis()
      .multi()
      .incr(full)
      .expire(full, seconds)
      .exec();
    const [failed, value] = replies?.[0] ?? [new Error("no reply"), null];
    if (failed) throw failed;
    return Number(value);
  } catch (error) {
    // Better counted per process than not at all, or refusing everyone.
    console.warn("[usage] Redis unavailable, counting in memory", error);
    return countLocally(key, seconds, Date.now());
  }
}

/** Counts one use. Returns why it's refused, for the user, or null. */
export async function overUsageLimit(
  userId: string,
  limit: UsageLimit,
): Promise<string | null> {
  const { max, seconds, what } = USAGE_LIMITS[limit];
  if ((await count(`${limit}:${userId}`, seconds)) <= max) return null;
  const again = seconds > HOUR ? "tomorrow" : "in an hour";
  return `That's a lot of ${what} at once. Try again ${again}.`;
}
