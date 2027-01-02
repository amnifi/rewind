import { isFreeModel } from "./ai-models";
import {
  AI_MODEL_KINDS,
  AI_PROVIDERS,
  type AiModelChoice,
  type AiModelKind,
  type AiProvider,
  type AiProviderSettings,
  type AiSettings,
  type AiSettingsScope,
  apiKeyHint,
  isCustomProvider,
  MAX_CUSTOM_PROVIDERS,
  normalizeBaseUrl,
  normalizeModelId,
  parseAiProvider,
  providerLabel,
} from "./ai-settings";
import { trustOf } from "./ai-target";
import {
  decryptString,
  encryptString,
  SecretboxDecryptError,
} from "./secretbox";

const API_KEY_MAX = 1024;
/**
 * The endpoint a provider talks to: whatever the user typed for an
 * OpenAI-compatible one, fixed for OpenAI and Claude.
 */
export function resolveBaseUrl(
  provider: AiProvider,
  typed: unknown,
  stored: AiProviderSettings,
): string | null {
  return provider === "anthropic" || provider === "openai"
    ? stored.baseUrl
    : normalizeBaseUrl(typed);
}

/**
 * The key to talk to `baseUrl` with: the one typed, else the stored one —
 * but only while the endpoint is unchanged. A stored key is never sent to a
 * URL it wasn't saved for, so changing the base URL means typing the key
 * again.
 */
export function resolveApiKey(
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
  try {
    return { apiKey: decryptString(stored.apiKeyEncrypted) };
  } catch (error) {
    if (error instanceof SecretboxDecryptError)
      return { error: "Re-enter the API key for this provider." };
    throw error;
  }
}

export const emptyProvider: AiProviderSettings = {
  baseUrl: "",
  apiKeyEncrypted: null,
  apiKeyHint: null,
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
  const label = providerLabel(provider, stored.name);
  const baseUrl = resolveBaseUrl(
    provider,
    formData.get(`${provider}.baseUrl`),
    stored,
  );
  if (!baseUrl) return { error: `Enter an http(s) base URL for ${label}.` };

  const typedKey = String(formData.get(`${provider}.apiKey`) ?? "").trim();
  if (formData.get(`${provider}.clearApiKey`) === "1") {
    return {
      settings: { ...stored, baseUrl, apiKeyEncrypted: null, apiKeyHint: null },
    };
  }
  if (typedKey) {
    const key = resolveApiKey(typedKey, baseUrl, stored);
    if ("error" in key) return { error: key.error };
    return {
      settings: {
        ...stored,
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

export async function readModelSettings(
  stored: AiSettings,
  scope: AiSettingsScope,
  formData: FormData,
) {
  const providers = { ...stored.providers };
  for (const id of formData.getAll("removeProvider")) {
    if (isCustomProvider(id)) delete providers[id];
  }
  const ids = new Set<AiProvider>(AI_PROVIDERS);
  for (const id of formData.getAll("customProvider")) {
    if (!isCustomProvider(id))
      return { ok: false as const, error: "Invalid provider ID." };
    ids.add(id);
  }
  const customIds = new Set(
    [...Object.keys(providers), ...ids].filter(isCustomProvider),
  );
  if (customIds.size > MAX_CUSTOM_PROVIDERS)
    return {
      ok: false as const,
      error: `Keep up to ${MAX_CUSTOM_PROVIDERS} custom providers.`,
    };
  const names = new Set<string>();
  for (const id of customIds) {
    if (!ids.has(id))
      names.add(providerLabel(id, providers[id].name).toLowerCase());
  }
  for (const provider of ids) {
    const saved = stored.providers[provider] ?? emptyProvider;
    const name = isCustomProvider(provider)
      ? String(formData.get(`${provider}.name`) ?? "").trim()
      : providerLabel(provider);
    if (!name || name.length > 50 || names.has(name.toLowerCase())) {
      return {
        ok: false as const,
        error: "Give each provider a unique name of up to 50 characters.",
      };
    }
    names.add(name.toLowerCase());
    const read = readProvider(
      formData,
      provider,
      isCustomProvider(provider) ? { ...saved, name } : saved,
    );
    if ("error" in read) return { ok: false as const, error: read.error };
    providers[provider] = read.settings;
  }

  const models = {} as Record<AiModelKind, AiModelChoice>;
  for (const kind of AI_MODEL_KINDS) {
    const provider = parseAiProvider(formData.get(`${kind}.provider`));
    if (!provider || !providers[provider]) {
      return {
        ok: false as const,
        error: `Pick a provider that offers ${KIND_LABELS[kind].toLowerCase()} models.`,
      };
    }
    const model = normalizeModelId(formData.get(`${kind}.model`));
    if (model && !providers[provider].apiKeyEncrypted) {
      return {
        ok: false as const,
        error: `${KIND_LABELS[kind]} uses ${providerLabel(provider, providers[provider].name)}, which has no API key. Add one, or pick another provider.`,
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
    const { baseUrl } = providers.openrouter;
    for (const kind of AI_MODEL_KINDS) {
      const { provider, model } = models[kind];
      if (!model) continue;
      const key = resolveApiKey("", baseUrl, providers.openrouter);
      if ("error" in key) return { ok: false as const, error: key.error };
      if (
        provider !== "openrouter" ||
        !(await isFreeModel(
          baseUrl,
          key.apiKey,
          model,
          trustOf(scope === "app"),
        ))
      ) {
        return {
          ok: false as const,
          error: `${KIND_LABELS[kind]} uses ${model}, which isn't a free OpenRouter model. Pick a free one, or allow paid models.`,
        };
      }
    }
  }

  return {
    ok: true as const,
    settings: { ...stored, providers, models, freeModelsOnly },
  };
}
