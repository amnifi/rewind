"use server";

import { revalidatePath } from "next/cache";
import {
  getAppAiSettings,
  getUserAiSettings,
  setAppAiSettings,
  setUserAiSettings,
  trustOf,
  webSearchTarget,
} from "@/lib/ai";
import {
  AiModelsError,
  isFreeModel,
  listProviderModels,
} from "@/lib/ai-models";
import {
  AI_MODEL_KINDS,
  AI_PROVIDERS,
  type AiModelChoice,
  type AiModelKind,
  type AiModelOption,
  type AiProvider,
  type AiProviderSettings,
  type AiSettings,
  type AiSettingsScope,
  apiKeyHint,
  normalizeBaseUrl,
  normalizeModelId,
  normalizeProjectId,
  normalizeSearxngUrl,
  parseAiProvider,
  parseWebSearchAuth,
  providerServes,
  type WebSearchSettings,
} from "@/lib/ai-settings";
import {
  decryptString,
  encryptString,
  secretboxConfigured,
} from "@/lib/secretbox";
import { getCurrentSession, requireAdmin } from "@/lib/session";
import { searchWeb, WebSearchError } from "@/lib/web-search";

type ActionResult<T = undefined> =
  | ({ ok: true } & (T extends undefined ? object : { data: T }))
  | { ok: false; error: string };

const API_KEY_MAX = 1024;

/** Where one scope's settings are read from and saved to. */
type SettingsStore = {
  load: () => Promise<AiSettings>;
  save: (settings: AiSettings) => Promise<void>;
};

/**
 * The settings a form edits. A user's own belong to them alone, so viewing
 * as someone can neither use nor replace them; the server's are for admins.
 */
async function settingsStore(
  scope: AiSettingsScope,
): Promise<SettingsStore | { error: string }> {
  if (!secretboxConfigured()) {
    return { error: "AI settings aren't available on this server yet." };
  }
  if (scope === "app") {
    await requireAdmin();
    return {
      load: async () => (await getAppAiSettings()).settings,
      save: setAppAiSettings,
    };
  }
  const { user, session } = await getCurrentSession();
  if (session.impersonatedBy) {
    return { error: "AI settings can't be changed while viewing as someone." };
  }
  return {
    load: () => getUserAiSettings(user.id),
    save: (settings) => setUserAiSettings(user.id, settings),
  };
}

function revalidateAiPages() {
  revalidatePath("/app/settings/ai");
  revalidatePath("/app/admin/ai");
}

/**
 * The endpoint a provider talks to: whatever the user typed for an
 * OpenAI-compatible one, always Anthropic's own for Claude.
 */
function resolveBaseUrl(
  provider: AiProvider,
  typed: unknown,
  stored: AiProviderSettings,
): string | null {
  return provider === "anthropic" ? stored.baseUrl : normalizeBaseUrl(typed);
}

/**
 * The key to talk to `baseUrl` with: the one typed, else the stored one —
 * but only while the endpoint is unchanged. A stored key is never sent to a
 * URL it wasn't saved for, so changing the base URL means typing the key
 * again.
 */
function resolveApiKey(
  typed: string,
  baseUrl: string,
  stored: AiProviderSettings,
): { apiKey: string | null } | { error: string } {
  if (typed) {
    if (typed.length > API_KEY_MAX || /\s/.test(typed)) {
      return { error: "That API key doesn't look right." };
    }
    return { apiKey: typed };
  }
  if (!stored.apiKeyEncrypted) return { apiKey: null };
  if (stored.baseUrl !== baseUrl) {
    return { error: "Enter the API key again for the new base URL." };
  }
  return { apiKey: decryptString(stored.apiKeyEncrypted) };
}

/** The provider's models for the pickers, without saving anything. */
export async function listAiModels(
  scope: AiSettingsScope,
  input: {
    provider: string;
    baseUrl: string;
    apiKey: string;
  },
): Promise<ActionResult<{ models: AiModelOption[] }>> {
  const store = await settingsStore(scope);
  if ("error" in store) return { ok: false, error: store.error };

  const provider = parseAiProvider(input.provider);
  if (!provider) return { ok: false, error: "Pick a provider." };
  const stored = (await store.load()).providers[provider];
  const baseUrl = resolveBaseUrl(provider, input.baseUrl, stored);
  if (!baseUrl) return { ok: false, error: "Enter an http(s) base URL." };
  const key = resolveApiKey(String(input.apiKey ?? "").trim(), baseUrl, stored);
  if ("error" in key) return { ok: false, error: key.error };

  try {
    const models = await listProviderModels(
      provider,
      baseUrl,
      key.apiKey,
      trustOf(scope === "app"),
    );
    return { ok: true, data: { models } };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof AiModelsError
          ? error.message
          : "Couldn't load models from the provider.",
    };
  }
}

const PROVIDER_LABELS: Record<AiProvider, string> = {
  openrouter: "OpenRouter",
  anthropic: "Claude",
};
const KIND_LABELS: Record<AiModelKind, string> = {
  text: "Text",
  vision: "Vision",
};

/** One provider's endpoint and key, from fields prefixed with its name. */
function readProvider(
  formData: FormData,
  provider: AiProvider,
  stored: AiProviderSettings,
): { settings: AiProviderSettings } | { error: string } {
  const label = PROVIDER_LABELS[provider];
  const baseUrl = resolveBaseUrl(
    provider,
    formData.get(`${provider}.baseUrl`),
    stored,
  );
  if (!baseUrl) return { error: `Enter an http(s) base URL for ${label}.` };

  const typedKey = String(formData.get(`${provider}.apiKey`) ?? "").trim();
  if (formData.get(`${provider}.clearApiKey`) === "1") {
    return { settings: { baseUrl, apiKeyEncrypted: null, apiKeyHint: null } };
  }
  if (typedKey) {
    const key = resolveApiKey(typedKey, baseUrl, stored);
    if ("error" in key) return { error: key.error };
    return {
      settings: {
        baseUrl,
        apiKeyEncrypted: encryptString(typedKey),
        apiKeyHint: apiKeyHint(typedKey),
      },
    };
  }
  if (stored.apiKeyEncrypted && stored.baseUrl !== baseUrl) {
    return { error: `Enter the ${label} API key again for the new base URL.` };
  }
  return { settings: { ...stored, baseUrl } };
}

/**
 * Both providers' endpoints and encrypted keys, for each job the provider
 * and model that serve it.
 */
export async function saveAiSettings(
  scope: AiSettingsScope,
  formData: FormData,
): Promise<ActionResult> {
  const store = await settingsStore(scope);
  if ("error" in store) return { ok: false, error: store.error };

  const stored = await store.load();
  const providers = {} as Record<AiProvider, AiProviderSettings>;
  for (const provider of AI_PROVIDERS) {
    const read = readProvider(formData, provider, stored.providers[provider]);
    if ("error" in read) return { ok: false, error: read.error };
    providers[provider] = read.settings;
  }

  const models = {} as Record<AiModelKind, AiModelChoice>;
  for (const kind of AI_MODEL_KINDS) {
    const provider = parseAiProvider(formData.get(`${kind}.provider`));
    if (!provider || !providerServes(provider, kind)) {
      return {
        ok: false,
        error: `Pick a provider that offers ${KIND_LABELS[kind].toLowerCase()} models.`,
      };
    }
    const model = normalizeModelId(formData.get(`${kind}.model`));
    if (model && !providers[provider].apiKeyEncrypted) {
      return {
        ok: false,
        error: `${KIND_LABELS[kind]} uses ${PROVIDER_LABELS[provider]}, which has no API key. Add one, or pick the other provider.`,
      };
    }
    models[kind] = { provider, model };
  }

  // Only the server's settings can be limited: it's their keys being spent.
  const freeModelsOnly =
    scope === "app"
      ? formData.get("freeModelsOnly") === "1"
      : stored.freeModelsOnly;
  if (freeModelsOnly) {
    const { baseUrl, apiKeyEncrypted } = providers.openrouter;
    const apiKey = apiKeyEncrypted ? decryptString(apiKeyEncrypted) : null;
    for (const kind of AI_MODEL_KINDS) {
      const { provider, model } = models[kind];
      if (!model) continue;
      if (
        provider !== "openrouter" ||
        !(await isFreeModel(baseUrl, apiKey, model, trustOf(scope === "app")))
      ) {
        return {
          ok: false,
          error: `${KIND_LABELS[kind]} uses ${model}, which isn't a free OpenRouter model. Pick a free one, or allow paid models.`,
        };
      }
    }
  }

  await store.save({
    ...stored,
    providers,
    models,
    freeModelsOnly,
  });
  revalidateAiPages();
  return { ok: true };
}

const SECRET_MAX = 4096;

function field(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

/**
 * SearXNG's address and auth from the form. As with provider keys, a stored
 * secret is only reused while it would go where it was saved for: the
 * bearer token to the same instance, the client secret to the same token
 * URL and client.
 */
function readWebSearch(
  formData: FormData,
  stored: WebSearchSettings,
): { settings: WebSearchSettings } | { error: string } {
  const enabled = formData.get("webSearch.enabled") === "1";
  const typedUrl = field(formData, "webSearch.url");
  const url = typedUrl ? normalizeSearxngUrl(typedUrl) : null;
  if (typedUrl && !url) {
    return { error: "Enter the SearXNG address as an http(s) URL." };
  }
  if (enabled && !url) {
    return { error: "Enter your SearXNG address to turn web search on." };
  }
  const auth = parseWebSearchAuth(formData.get("webSearch.auth"));
  if (!auth) return { error: "Pick how to sign in to SearXNG." };

  const settings: WebSearchSettings = {
    ...stored,
    enabled,
    url,
    auth,
  };

  const typedToken = field(formData, "webSearch.token");
  if (typedToken.length > SECRET_MAX || /\s/.test(typedToken)) {
    return { error: "That bearer token doesn't look right." };
  }
  if (typedToken) settings.tokenEncrypted = encryptString(typedToken);
  else if (stored.tokenEncrypted && stored.url !== url) {
    settings.tokenEncrypted = null;
  }

  const typedTokenUrl = field(formData, "webSearch.tokenUrl");
  settings.tokenUrl = typedTokenUrl ? normalizeBaseUrl(typedTokenUrl) : null;
  if (typedTokenUrl && !settings.tokenUrl) {
    return { error: "Enter the token URL as an http(s) URL." };
  }
  settings.clientId = normalizeModelId(formData.get("webSearch.clientId"));
  const typedProjectId = field(formData, "webSearch.projectId");
  settings.projectId = normalizeProjectId(typedProjectId);
  if (typedProjectId && !settings.projectId) {
    return { error: "That project ID doesn't look right." };
  }
  settings.scope = field(formData, "webSearch.scope").slice(0, 1000) || null;
  const typedSecret = field(formData, "webSearch.clientSecret");
  if (typedSecret.length > SECRET_MAX) {
    return { error: "That client secret is too long." };
  }
  if (typedSecret) {
    settings.clientSecretEncrypted = encryptString(typedSecret);
  } else if (
    stored.clientSecretEncrypted &&
    (stored.tokenUrl !== settings.tokenUrl ||
      stored.clientId !== settings.clientId)
  ) {
    settings.clientSecretEncrypted = null;
  }

  if (auth === "bearer" && !settings.tokenEncrypted) {
    return {
      error:
        stored.tokenEncrypted && stored.url !== url
          ? "Enter the bearer token again for the new address."
          : "Enter a bearer token, or pick another sign-in.",
    };
  }
  if (auth === "oauth") {
    if (!settings.tokenUrl || !settings.clientId) {
      return { error: "Enter the token URL and client ID." };
    }
    if (!settings.clientSecretEncrypted) {
      return {
        error: stored.clientSecretEncrypted
          ? "Enter the client secret again for the new token URL or client."
          : "Enter the client secret.",
      };
    }
  }
  return { settings };
}

/** Where web search goes and how it signs in, kept with the AI settings. */
export async function saveWebSearchSettings(
  scope: AiSettingsScope,
  formData: FormData,
): Promise<ActionResult> {
  const store = await settingsStore(scope);
  if ("error" in store) return { ok: false, error: store.error };

  const stored = await store.load();
  const read = readWebSearch(formData, stored.webSearch);
  if ("error" in read) return { ok: false, error: read.error };
  await store.save({ ...stored, webSearch: read.settings });
  revalidateAiPages();
  return { ok: true };
}

/** One search with what the form holds, without saving it. */
export async function testWebSearch(
  scope: AiSettingsScope,
  formData: FormData,
): Promise<ActionResult<{ results: number; first: string | null }>> {
  const store = await settingsStore(scope);
  if ("error" in store) return { ok: false, error: store.error };

  const stored = await store.load();
  // Testing shouldn't need the switch on.
  formData.delete("webSearch.enabled");
  const read = readWebSearch(formData, stored.webSearch);
  if ("error" in read) return { ok: false, error: read.error };
  const target = webSearchTarget(read.settings, trustOf(scope === "app"));
  if (!target) return { ok: false, error: "Enter your SearXNG address." };
  try {
    const answer = await searchWeb(target, { query: "SearXNG" });
    return {
      ok: true,
      data: {
        results: answer.results.length,
        first: answer.results[0]?.title || null,
      },
    };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof WebSearchError
          ? error.message
          : "Couldn't reach the search server.",
    };
  }
}
