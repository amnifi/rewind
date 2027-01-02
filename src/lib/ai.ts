import { eq } from "drizzle-orm";
import { db } from "@/db";
import { appSettings, userAiSettings } from "@/db/schema";
import {
  type AiSettings,
  parseAiSettings,
  type ResolvedAiSettings,
  resolveAiSettings,
  type WebSearchSettings,
  webSearchScope,
} from "@/lib/ai-settings";
import type { OutboundTrust } from "@/lib/outbound";
import { decryptString } from "@/lib/secretbox";
import type { WebSearchTarget } from "@/lib/web-search";
import { trustOf } from "./ai-target";

/** Server-only: the user's AI settings, with keys still sealed. */
export async function getUserAiSettings(userId: string): Promise<AiSettings> {
  const [row] = await db
    .select({ settings: userAiSettings.settings })
    .from(userAiSettings)
    .where(eq(userAiSettings.userId, userId));
  return parseAiSettings(row?.settings);
}

export async function setUserAiSettings(
  userId: string,
  settings: AiSettings,
): Promise<void> {
  const value = parseAiSettings(settings);
  await db
    .insert(userAiSettings)
    .values({ userId, settings: value })
    .onConflictDoUpdate({
      target: userAiSettings.userId,
      set: { settings: value },
    });
}

const APP_ROW_ID = "default";

/** Server-only: the server's own AI settings and whether they're shared. */
export async function getAppAiSettings(): Promise<{
  settings: AiSettings;
  shared: boolean;
}> {
  const [row] = await db
    .select({ settings: appSettings.aiSettings, shared: appSettings.aiShared })
    .from(appSettings)
    .where(eq(appSettings.id, APP_ROW_ID));
  return {
    settings: parseAiSettings(row?.settings),
    shared: row?.shared ?? false,
  };
}

export async function setAppAiSettings(settings: AiSettings): Promise<void> {
  const value = parseAiSettings(settings);
  await db
    .insert(appSettings)
    .values({ id: APP_ROW_ID, aiSettings: value })
    .onConflictDoUpdate({
      target: appSettings.id,
      set: { aiSettings: value },
    });
}

export async function setAppAiShared(shared: boolean): Promise<void> {
  await db
    .insert(appSettings)
    .values({ id: APP_ROW_ID, aiShared: shared })
    .onConflictDoUpdate({ target: appSettings.id, set: { aiShared: shared } });
}

/**
 * Server-only: the settings the user's AI actually runs on: their own, with
 * the server's filling in what they haven't set up when an admin shares it.
 */
export async function getEffectiveAiSettings(
  userId: string,
): Promise<ResolvedAiSettings> {
  const [user, app] = await Promise.all([
    getUserAiSettings(userId),
    getAppAiSettings(),
  ]);
  return resolveAiSettings(user, app.shared ? app.settings : null);
}

/**
 * Server-only: SearXNG with its secrets decrypted, or null while the user
 * hasn't set up all its auth needs. Ignores the on/off switch, so a search
 * can be tried before turning it on.
 */
export function webSearchTarget(
  settings: WebSearchSettings,
  trust: OutboundTrust,
): WebSearchTarget | null {
  const { url, auth } = settings;
  if (!url) return null;
  if (auth === "none") return { baseUrl: url, trust, auth: { type: "none" } };
  if (auth === "bearer") {
    return settings.tokenEncrypted
      ? {
          baseUrl: url,
          trust,
          auth: {
            type: "bearer",
            token: decryptString(settings.tokenEncrypted),
          },
        }
      : null;
  }
  const { tokenUrl, clientId, clientSecretEncrypted } = settings;
  return tokenUrl && clientId && clientSecretEncrypted
    ? {
        baseUrl: url,
        trust,
        auth: {
          type: "oauth",
          tokenUrl,
          clientId,
          clientSecret: decryptString(clientSecretEncrypted),
          scope: webSearchScope(settings),
        },
      }
    : null;
}

/** Server-only: the user's web search, when it is on and complete. */
export async function getUserWebSearch(
  userId: string,
): Promise<WebSearchTarget | null> {
  const { settings, fromApp } = await getEffectiveAiSettings(userId);
  return settings.webSearch.enabled
    ? webSearchTarget(settings.webSearch, trustOf(fromApp.webSearch))
    : null;
}
