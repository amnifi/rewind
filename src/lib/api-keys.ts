import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { apikey } from "@/db/schema";
import { auth } from "@/lib/auth";

/** What a key may do with the workspace: read everything, or also write. */
export type ApiKeyAccess = "read" | "write";

export type ApiKeyRow = {
  id: string;
  name: string;
  /** First characters of the key, enough to tell two keys apart. */
  start: string | null;
  access: ApiKeyAccess;
  createdAt: string;
  expiresAt: string | null;
  lastUsedAt: string | null;
};

/** How many keys one person may hold at a time. */
export const MAX_API_KEYS = 20;

/** Lifetimes the app offers, in days; `null` is a key that never expires. */
export const API_KEY_LIFETIMES = [30, 90, 365, null] as const;
export type ApiKeyLifetime = (typeof API_KEY_LIFETIMES)[number];

const NAME_MAX = 60;

/** The access level a key was made with; keys made elsewhere may write. */
function accessOf(metadata: unknown): ApiKeyAccess {
  const parsed =
    typeof metadata === "string"
      ? (() => {
          try {
            return JSON.parse(metadata) as unknown;
          } catch {
            return null;
          }
        })()
      : metadata;
  const access =
    parsed && typeof parsed === "object" && "access" in parsed
      ? (parsed as { access?: unknown }).access
      : undefined;
  return access === "read" ? "read" : "write";
}

function row(key: typeof apikey.$inferSelect): ApiKeyRow {
  return {
    id: key.id,
    name: key.name ?? "API key",
    start: key.start,
    access: accessOf(key.metadata),
    createdAt: key.createdAt.toISOString(),
    expiresAt: key.expiresAt?.toISOString() ?? null,
    lastUsedAt: key.lastRequest?.toISOString() ?? null,
  };
}

/** The person's own keys, newest first. */
export async function listApiKeys(userId: string): Promise<ApiKeyRow[]> {
  const keys = await db
    .select()
    .from(apikey)
    .where(eq(apikey.referenceId, userId))
    .orderBy(desc(apikey.createdAt));
  return keys.map(row);
}

/**
 * Makes a key for the user. The plaintext key comes back once and is never
 * readable again: only its hash is stored.
 */
export async function createApiKey(
  userId: string,
  input: { name: string; access: ApiKeyAccess; expiresInDays: ApiKeyLifetime },
): Promise<{ key: string; row: ApiKeyRow } | { error: string }> {
  const name = input.name.trim();
  if (!name) return { error: "Give the key a name." };
  if (name.length > NAME_MAX) {
    return { error: `Keep the name under ${NAME_MAX} characters.` };
  }
  if (
    input.expiresInDays !== null &&
    !API_KEY_LIFETIMES.includes(input.expiresInDays)
  ) {
    return { error: "Pick one of the offered lifetimes." };
  }
  const count = await db.$count(apikey, eq(apikey.referenceId, userId));
  if (count >= MAX_API_KEYS) {
    return {
      error: `You already have ${MAX_API_KEYS} keys. Revoke one to make another.`,
    };
  }
  const created = await auth.api.createApiKey({
    body: {
      userId,
      name,
      metadata: { access: input.access },
      ...(input.expiresInDays
        ? { expiresIn: input.expiresInDays * 24 * 60 * 60 }
        : {}),
    },
  });
  return {
    key: created.key,
    row: {
      id: created.id,
      name: created.name ?? name,
      start: created.start,
      access: input.access,
      createdAt: new Date(created.createdAt).toISOString(),
      expiresAt: created.expiresAt
        ? new Date(created.expiresAt).toISOString()
        : null,
      lastUsedAt: null,
    },
  };
}

/** Revokes one of the user's own keys; another person's id does nothing. */
export async function revokeApiKey(userId: string, keyId: string) {
  const deleted = await db
    .delete(apikey)
    .where(and(eq(apikey.id, keyId), eq(apikey.referenceId, userId)))
    .returning({ id: apikey.id });
  if (!deleted.length) return { error: "That key is already gone." };
  return { ok: true as const };
}

/**
 * Checks a key sent by a script or MCP client. Covers expiry, the enabled
 * flag and the key's own rate limit; the caller still checks the account.
 */
export async function verifyApiKey(
  key: string,
): Promise<{ userId: string; access: ApiKeyAccess } | { error: string }> {
  const result = await auth.api.verifyApiKey({ body: { key } });
  if (!result.valid || !result.key) {
    const message = result.error?.message;
    return {
      error:
        typeof message === "string" ? message : "That API key isn't valid.",
    };
  }
  return {
    userId: result.key.referenceId,
    access: accessOf(result.key.metadata),
  };
}
