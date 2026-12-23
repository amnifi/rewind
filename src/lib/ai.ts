import { eq } from "drizzle-orm";
import { db } from "@/db";
import { appSettings, userAiSettings } from "@/db/schema";
import { isFreeModel } from "@/lib/ai-models";
import {
  AI_PROVIDERS,
  type AiModelKind,
  type AiProvider,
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

/** An address an admin set for everyone may be internal; a user's may not. */
export function trustOf(fromApp: boolean): OutboundTrust {
  return fromApp ? "admin" : "user";
}

/** One job, ready to call: its provider, endpoint, decrypted key and model. */
export type AiTarget = {
  provider: AiProvider;
  baseUrl: string;
  apiKey: string;
  model: string;
  /** An address from the server's own settings may be internal. */
  trust: OutboundTrust;
};

/**
 * Whether a job may run under the settings it resolved from: anything, unless
 * they are free-only, when only a free OpenRouter model may.
 */
async function allowedTarget(
  target: AiTarget | null,
  freeOnly: boolean,
): Promise<AiTarget | null> {
  if (!target || !freeOnly) return target;
  if (target.provider !== "openrouter") return null;
  return (await isFreeModel(
    target.baseUrl,
    target.apiKey,
    target.model,
    target.trust,
  ))
    ? target
    : null;
}

/**
 * Server-only: each of the user's jobs with its key decrypted. A job is null
 * when it has no model or its provider has no key.
 */
export async function getUserAiConfig(
  userId: string,
): Promise<Record<AiModelKind, AiTarget | null>> {
  const { settings, fromApp, freeOnly } = await getEffectiveAiSettings(userId);
  const trust = trustOf(fromApp.models);
  const keys = new Map<AiProvider, string>();
  for (const provider of AI_PROVIDERS) {
    const envelope = settings.providers[provider].apiKeyEncrypted;
    if (envelope) keys.set(provider, decryptString(envelope));
  }
  const target = (kind: AiModelKind): AiTarget | null => {
    const { provider, model } = settings.models[kind];
    const apiKey = keys.get(provider);
    return model && apiKey
      ? {
          provider,
          baseUrl: settings.providers[provider].baseUrl,
          apiKey,
          model,
          trust,
        }
      : null;
  };
  const [text, vision] = await Promise.all(
    (["text", "vision"] as const).map((kind) =>
      allowedTarget(target(kind), freeOnly),
    ),
  );
  return { text, vision };
}

/**
 * Server-only: a text model the user picked in the assistant, on one of
 * the providers they run on (their own, or the server's shared ones). Null
 * when that provider has no key; the model id isn't checked against the
 * provider's list, except on free-only settings, where it must be free.
 */
export async function getUserTextTarget(
  userId: string,
  provider: AiProvider,
  model: string,
): Promise<AiTarget | null> {
  const { settings, fromApp, freeOnly } = await getEffectiveAiSettings(userId);
  const { baseUrl, apiKeyEncrypted } = settings.providers[provider];
  if (!apiKeyEncrypted) return null;
  return allowedTarget(
    {
      provider,
      baseUrl,
      apiKey: decryptString(apiKeyEncrypted),
      model,
      trust: trustOf(fromApp.models),
    },
    freeOnly,
  );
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
