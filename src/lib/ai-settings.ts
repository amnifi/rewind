/**
 * Each user's own AI setup. Two providers: `openrouter`, any endpoint that
 * speaks the OpenAI API (OpenRouter by default), and `anthropic`, Claude
 * through Anthropic's own API. Each holds only its endpoint and key. Every
 * job (text, vision) then names its own provider and model, so
 * text can run on OpenRouter while vision runs on Claude. Pure: the stored
 * jsonb goes through `parseAiSettings`, so a missing row or a hand-edited
 * value reads as something valid. Keys from the Notes app that Rewind has no
 * use for (embeddings, autocomplete, editor features) are ignored.
 *
 * API keys are stored only as secretbox envelopes (`lib/secretbox`) and never
 * leave the server. Pages get `AiSettingsView`, which says whether a key is
 * set and shows its last four characters, nothing more.
 */

export const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";
export const ANTHROPIC_BASE_URL = "https://api.anthropic.com";

export const AI_PROVIDERS = ["openrouter", "anthropic"] as const;
export type AiProvider = (typeof AI_PROVIDERS)[number];

export const AI_MODEL_KINDS = ["text", "vision"] as const;
export type AiModelKind = (typeof AI_MODEL_KINDS)[number];

/** Which jobs each provider can serve. */
export const AI_PROVIDER_KINDS: Record<AiProvider, readonly AiModelKind[]> = {
  openrouter: AI_MODEL_KINDS,
  anthropic: AI_MODEL_KINDS,
};

export function providerServes(provider: AiProvider, kind: AiModelKind) {
  return AI_PROVIDER_KINDS[provider].includes(kind);
}

export type AiProviderSettings = {
  /** API root, without a trailing slash, e.g. `.../api/v1`. */
  baseUrl: string;
  /** secretbox envelope of the API key, or null when none is set. */
  apiKeyEncrypted: string | null;
  /** Last four characters of the key, so its owner can tell which one it is. */
  apiKeyHint: string | null;
};

/** One job's model and the provider that serves it. */
export type AiModelChoice = { provider: AiProvider; model: string | null };

export const WEB_SEARCH_AUTHS = ["none", "bearer", "oauth"] as const;
/**
 * How to get past whatever guards the SearXNG instance: nothing (one on a
 * private network), a fixed bearer token, or a token minted with an OAuth
 * client-credentials grant (Zitadel, Keycloak, … in front of it).
 */
export type WebSearchAuth = (typeof WEB_SEARCH_AUTHS)[number];

export type WebSearchSettings = {
  enabled: boolean;
  /** SearXNG root, without `/search` or a trailing slash. */
  url: string | null;
  auth: WebSearchAuth;
  /** secretbox envelope of the fixed bearer token. */
  tokenEncrypted: string | null;
  tokenUrl: string | null;
  clientId: string | null;
  /** secretbox envelope of the OAuth client secret. */
  clientSecretEncrypted: string | null;
  /**
   * Zitadel project the token must be for: it becomes the
   * `urn:zitadel:iam:org:project:id:<id>:aud` scope, without which the
   * token's audience leaves the project out and the proxy turns it away.
   */
  projectId: string | null;
  /** Any further scopes, space-separated. */
  scope: string | null;
};

export type AiSettings = {
  providers: Record<AiProvider, AiProviderSettings>;
  models: Record<AiModelKind, AiModelChoice>;
  webSearch: WebSearchSettings;
  /**
   * Only free OpenRouter models may run on these settings. Set on the
   * server's settings, so people using its keys can't spend on paid models.
   */
  freeModelsOnly: boolean;
};

/** What a page may see of one provider: everything except the key itself. */
export type AiProviderSettingsView = Omit<
  AiProviderSettings,
  "apiKeyEncrypted"
> & { hasApiKey: boolean };

/** What a page may see of web search: everything except the secrets. */
export type WebSearchSettingsView = Omit<
  WebSearchSettings,
  "tokenEncrypted" | "clientSecretEncrypted"
> & { hasToken: boolean; hasClientSecret: boolean };

export type AiSettingsView = {
  providers: Record<AiProvider, AiProviderSettingsView>;
  models: Record<AiModelKind, AiModelChoice>;
  webSearch: WebSearchSettingsView;
  freeModelsOnly: boolean;
};

export const DEFAULT_AI_SETTINGS: AiSettings = {
  providers: {
    openrouter: {
      baseUrl: OPENROUTER_BASE_URL,
      apiKeyEncrypted: null,
      apiKeyHint: null,
    },
    anthropic: {
      baseUrl: ANTHROPIC_BASE_URL,
      apiKeyEncrypted: null,
      apiKeyHint: null,
    },
  },
  models: {
    text: { provider: "openrouter", model: null },
    vision: { provider: "openrouter", model: null },
  },
  webSearch: {
    enabled: false,
    url: null,
    auth: "none",
    tokenEncrypted: null,
    tokenUrl: null,
    clientId: null,
    clientSecretEncrypted: null,
    projectId: null,
    scope: null,
  },
  freeModelsOnly: false,
};

const MODEL_ID_MAX = 200;

function optionalString(value: unknown, max = MODEL_ID_MAX): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed && trimmed.length <= max ? trimmed : null;
}

/**
 * An `http(s)` URL with no trailing slash, or null. Credentials in the URL
 * and other schemes are refused: the key is sent to whatever this names.
 */
export function normalizeBaseUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password || url.search || url.hash) return null;
  return url.toString().replace(/\/+$/, "");
}

export function normalizeModelId(value: unknown): string | null {
  return optionalString(value);
}

function parseProviderSettings(
  value: unknown,
  provider: AiProvider,
): AiProviderSettings {
  const raw = (value ?? {}) as Partial<
    Record<keyof AiProviderSettings, unknown>
  >;
  const fallback = DEFAULT_AI_SETTINGS.providers[provider];
  return {
    // Claude is always Anthropic's own endpoint: the key is never sent
    // anywhere else.
    baseUrl:
      provider === "anthropic"
        ? fallback.baseUrl
        : (normalizeBaseUrl(raw.baseUrl) ?? fallback.baseUrl),
    apiKeyEncrypted: optionalString(raw.apiKeyEncrypted, 4096),
    apiKeyHint: optionalString(raw.apiKeyHint, 8),
  };
}

export function parseAiProvider(value: unknown): AiProvider | null {
  return AI_PROVIDERS.find((p) => p === value) ?? null;
}

/** An unknown provider, or one that can't serve the job, drops the choice. */
function parseChoice(value: unknown, kind: AiModelKind): AiModelChoice {
  const raw = (value ?? {}) as { provider?: unknown; model?: unknown };
  const provider = parseAiProvider(raw.provider);
  return provider && providerServes(provider, kind)
    ? { provider, model: optionalString(raw.model) }
    : DEFAULT_AI_SETTINGS.models[kind];
}

/**
 * The SearXNG root someone means, whether they gave the root or its
 * `/search` endpoint: `http://searxng:8080/search` and `http://searxng:8080`
 * both read as the latter.
 */
export function normalizeSearxngUrl(value: unknown): string | null {
  const url = normalizeBaseUrl(value);
  return url ? url.replace(/\/search$/, "") : null;
}

/** A Zitadel resource id: digits in practice, letters allowed to be safe. */
export function normalizeProjectId(value: unknown): string | null {
  const id = optionalString(value, 64);
  return id && /^[A-Za-z0-9_-]+$/.test(id) ? id : null;
}

/**
 * The scope to ask for: the project's audience (with `openid`, as Zitadel
 * expects) and whatever else was entered, each scope once.
 */
export function webSearchScope(
  settings: Pick<WebSearchSettings, "projectId" | "scope">,
): string | null {
  const parts = [
    ...(settings.projectId
      ? ["openid", `urn:zitadel:iam:org:project:id:${settings.projectId}:aud`]
      : []),
    ...(settings.scope ?? "").split(/\s+/),
  ].filter(Boolean);
  return parts.length ? [...new Set(parts)].join(" ") : null;
}

export function parseWebSearchAuth(value: unknown): WebSearchAuth | null {
  return WEB_SEARCH_AUTHS.find((a) => a === value) ?? null;
}

function parseWebSearchSettings(value: unknown): WebSearchSettings {
  const raw = (value ?? {}) as Partial<
    Record<keyof WebSearchSettings, unknown>
  >;
  const url = normalizeSearxngUrl(raw.url);
  return {
    // Nothing to search without an instance.
    enabled: raw.enabled === true && url !== null,
    url,
    auth: parseWebSearchAuth(raw.auth) ?? "none",
    tokenEncrypted: optionalString(raw.tokenEncrypted, 8192),
    tokenUrl: normalizeBaseUrl(raw.tokenUrl),
    clientId: optionalString(raw.clientId, 300),
    clientSecretEncrypted: optionalString(raw.clientSecretEncrypted, 4096),
    projectId: normalizeProjectId(raw.projectId),
    scope: optionalString(raw.scope, 1000),
  };
}

export function parseAiSettings(value: unknown): AiSettings {
  const raw = (value ?? {}) as Record<string, unknown>;
  const providers = (raw.providers ?? {}) as Record<string, unknown>;
  const models = (raw.models ?? {}) as Record<string, unknown>;
  return {
    providers: {
      openrouter: parseProviderSettings(providers.openrouter, "openrouter"),
      anthropic: parseProviderSettings(providers.anthropic, "anthropic"),
    },
    models: {
      text: parseChoice(models.text, "text"),
      vision: parseChoice(models.vision, "vision"),
    },
    webSearch: parseWebSearchSettings(raw.webSearch),
    freeModelsOnly: raw.freeModelsOnly === true,
  };
}

/** Whose AI settings a form edits: the signed-in user's, or the server's. */
export type AiSettingsScope = "user" | "app";

/** Models are someone's own once they have a key for either provider. */
export function hasOwnModels(settings: AiSettings): boolean {
  return AI_PROVIDERS.some((p) => settings.providers[p].apiKeyEncrypted);
}

/** Web search is someone's own once they have entered an instance. */
export function hasOwnWebSearch(settings: AiSettings): boolean {
  return settings.webSearch.url !== null;
}

export type ResolvedAiSettings = {
  settings: AiSettings;
  /** Which parts come from the server's settings rather than the user's. */
  fromApp: { models: boolean; webSearch: boolean };
  /** Only free OpenRouter models may run: the server's models, limited. */
  freeOnly: boolean;
};

/**
 * What a user's AI runs on: their own settings, part by part, and for any
 * part they haven't set up, the server's when an admin shares them
 * (`app` is null otherwise). Providers and models move
 * together, so a job never runs on one setup's model with the other's key;
 * web search moves on its own.
 */
export function resolveAiSettings(
  user: AiSettings,
  app: AiSettings | null,
): ResolvedAiSettings {
  const models = app !== null && !hasOwnModels(user) && hasOwnModels(app);
  const webSearch =
    app !== null && !hasOwnWebSearch(user) && hasOwnWebSearch(app);
  const base = models && app ? app : user;
  return {
    settings: {
      providers: base.providers,
      models: base.models,
      webSearch: webSearch && app ? app.webSearch : user.webSearch,
      freeModelsOnly: base.freeModelsOnly,
    },
    fromApp: { models, webSearch },
    freeOnly: models && base.freeModelsOnly,
  };
}

function toProviderView(settings: AiProviderSettings): AiProviderSettingsView {
  const { apiKeyEncrypted, ...rest } = settings;
  return { ...rest, hasApiKey: apiKeyEncrypted !== null };
}

function toWebSearchView(settings: WebSearchSettings): WebSearchSettingsView {
  const { tokenEncrypted, clientSecretEncrypted, ...rest } = settings;
  return {
    ...rest,
    hasToken: tokenEncrypted !== null,
    hasClientSecret: clientSecretEncrypted !== null,
  };
}

export function toAiSettingsView(settings: AiSettings): AiSettingsView {
  return {
    webSearch: toWebSearchView(settings.webSearch),
    providers: {
      openrouter: toProviderView(settings.providers.openrouter),
      anthropic: toProviderView(settings.providers.anthropic),
    },
    models: settings.models,
    freeModelsOnly: settings.freeModelsOnly,
  };
}

export function apiKeyHint(apiKey: string): string {
  return apiKey.slice(-4);
}

export type AiModelOption = {
  id: string;
  name: string | null;
  /** Which pickers list it. */
  kinds: AiModelKind[];
  /**
   * Whether it can call tools, when the provider says: OpenRouter lists each
   * model's supported parameters; a bare OpenAI-compatible server doesn't,
   * and every Claude model can.
   */
  tools?: boolean;
  /** Costs nothing to run, when the provider lists prices (OpenRouter). */
  free?: boolean;
};

type RawModel = {
  id?: unknown;
  name?: unknown;
  architecture?: {
    input_modalities?: unknown;
    output_modalities?: unknown;
  };
  supported_parameters?: unknown;
  pricing?: Record<string, unknown> | null;
};

/**
 * OpenRouter's own free variants end in `:free`; anything else is free only
 * when its listed prompt and completion prices are both zero.
 */
export function isFreeModelId(id: string): boolean {
  return id.endsWith(":free");
}

function isFreePricing(pricing: RawModel["pricing"]): boolean {
  if (!pricing || typeof pricing !== "object") return false;
  const price = (value: unknown) =>
    typeof value === "string" || typeof value === "number"
      ? Number(value)
      : Number.NaN;
  return price(pricing.prompt) === 0 && price(pricing.completion) === 0;
}

function stringList(value: unknown): string[] | null {
  return Array.isArray(value)
    ? value.filter((v): v is string => typeof v === "string")
    : null;
}

/**
 * Sorts a `/models` listing into the text and vision pickers. OpenRouter
 * describes each model's modalities, so those decide; a plain OpenAI-compatible
 * server lists bare ids, so the name is the only hint: anything with "embed" in
 * it is left out and everything else is offered for both text and vision.
 */
export function classifyModel(raw: RawModel): AiModelOption | null {
  const id = normalizeModelId(raw.id);
  if (!id) return null;
  const name = optionalString(raw.name, 300);
  const input = stringList(raw.architecture?.input_modalities);
  const output = stringList(raw.architecture?.output_modalities);
  const parameters = stringList(raw.supported_parameters);
  const extra = {
    ...(parameters ? { tools: parameters.includes("tools") } : {}),
    ...(isFreeModelId(id) || isFreePricing(raw.pricing) ? { free: true } : {}),
  };

  if (input && output) {
    const kinds: AiModelKind[] = [];
    if (output.includes("text")) {
      kinds.push("text");
      if (input.includes("image")) kinds.push("vision");
    }
    return kinds.length ? { id, name, kinds, ...extra } : null;
  }

  return /embed/i.test(id)
    ? null
    : { id, name, kinds: ["text", "vision"], ...extra };
}

/** Classified, de-duplicated and sorted by id. */
export function classifyModels(raws: unknown[]): AiModelOption[] {
  const byId = new Map<string, AiModelOption>();
  for (const raw of raws) {
    if (!raw || typeof raw !== "object") continue;
    const option = classifyModel(raw as RawModel);
    if (!option) continue;
    const existing = byId.get(option.id);
    byId.set(
      option.id,
      existing
        ? {
            ...existing,
            kinds: [...new Set([...existing.kinds, ...option.kinds])],
          }
        : option,
    );
  }
  return [...byId.values()].sort((a, b) => a.id.localeCompare(b.id));
}

type RawClaudeModel = {
  id?: unknown;
  display_name?: unknown;
  capabilities?: { image_input?: { supported?: unknown } } | null;
};

/**
 * Sorts Anthropic's `/v1/models` listing into the text and vision pickers.
 * Every Claude model writes text; `capabilities` says which read images, and
 * a model listed without capabilities is offered for both.
 */
export function classifyClaudeModels(raws: RawClaudeModel[]): AiModelOption[] {
  const options: AiModelOption[] = [];
  for (const raw of raws) {
    const id = normalizeModelId(raw.id);
    if (!id) continue;
    const vision = raw.capabilities?.image_input?.supported !== false;
    options.push({
      id,
      name: optionalString(raw.display_name, 300),
      kinds: vision ? ["text", "vision"] : ["text"],
      tools: true,
    });
  }
  return options;
}
