import type { UIMessage } from "ai";

/**
 * Each job selects a provider and model. Existing OpenRouter connections
 * keep their saved endpoint. Additional compatible connections have stable
 * IDs so renaming one never moves a model or key to a different provider.
 * API keys are stored only as secretbox envelopes (`lib/secretbox`) and never
 * leave the server. Pages get `AiSettingsView`, which says whether a key is
 * set and shows its last four characters, nothing more.
 */

export const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";
export const ANTHROPIC_BASE_URL = "https://api.anthropic.com";

export const OPENAI_BASE_URL = "https://api.openai.com/v1";
export const MAX_CUSTOM_PROVIDERS = 8;
export const AI_PROVIDERS = ["openai", "anthropic", "openrouter"] as const;
export type CustomProvider = `custom-${string}`;
export type AiProvider = (typeof AI_PROVIDERS)[number] | CustomProvider;
export const PROVIDER_LABELS = {
  openai: "OpenAI",
  anthropic: "Claude",
  openrouter: "OpenRouter",
};

export function isCustomProvider(value: unknown): value is CustomProvider {
  return (
    typeof value === "string" &&
    /^custom-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value)
  );
}

export function providerIds(providers: object): AiProvider[] {
  return [...AI_PROVIDERS, ...Object.keys(providers).filter(isCustomProvider)];
}

export function providerLabel(provider: AiProvider, name?: string) {
  return isCustomProvider(provider)
    ? name?.trim() || "Custom provider"
    : PROVIDER_LABELS[provider];
}

export const AI_MODEL_KINDS = ["text", "vision"] as const;
export type AiModelKind = (typeof AI_MODEL_KINDS)[number];

export type AiProviderSettings = {
  name?: string;
  /** API root, without a trailing slash, e.g. `.../api/v1`. */
  baseUrl: string;
  /** secretbox envelope of the API key, or null when none is set. */
  apiKeyEncrypted: string | null;
  /** Last four characters of the key, so its owner can tell which one it is. */
  apiKeyHint: string | null;
};

/** One job's model and the provider that serves it. */
export type AiModelChoice = { provider: AiProvider; model: string | null };

/** Every turn replays the full history, including image attachments. */
export function chatHasImages(messages: UIMessage[]) {
  return messages.some((message) =>
    message.parts.some(
      (part) => part.type === "file" && part.mediaType.startsWith("image/"),
    ),
  );
}

export function defaultChatModel(
  models: AiSettings["models"],
  hasImages: boolean,
) {
  return hasImages && models.vision.model ? models.vision : models.text;
}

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
    openai: {
      baseUrl: OPENAI_BASE_URL,
      apiKeyEncrypted: null,
      apiKeyHint: null,
    },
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
  return {
    ...(isCustomProvider(provider)
      ? { name: optionalString(raw.name, 50) ?? "Custom provider" }
      : {}),
    baseUrl:
      provider === "anthropic"
        ? ANTHROPIC_BASE_URL
        : provider === "openai"
          ? OPENAI_BASE_URL
          : (normalizeBaseUrl(raw.baseUrl) ??
            (provider === "openrouter" ? OPENROUTER_BASE_URL : "")),
    apiKeyEncrypted: optionalString(raw.apiKeyEncrypted, 4096),
    apiKeyHint: optionalString(raw.apiKeyHint, 8),
  };
}

export function parseAiProvider(value: unknown): AiProvider | null {
  if (isCustomProvider(value)) return value;
  return AI_PROVIDERS.find((p) => p === value) ?? null;
}

/** An unknown provider, or one that can't serve the job, drops the choice. */
function parseChoice(
  value: unknown,
  kind: AiModelKind,
  providers: AiSettings["providers"],
): AiModelChoice {
  const raw = (value ?? {}) as { provider?: unknown; model?: unknown };
  const provider = parseAiProvider(raw.provider);
  return provider && providers[provider]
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
  const parsed = {} as AiSettings["providers"];
  for (const id of providerIds(providers)) {
    const settings = parseProviderSettings(providers[id], id);
    if (settings.baseUrl) parsed[id] = settings;
  }
  return {
    providers: parsed,
    models: {
      text: parseChoice(models.text, "text", parsed),
      vision: parseChoice(models.vision, "vision", parsed),
    },
    webSearch: parseWebSearchSettings(raw.webSearch),
    freeModelsOnly: raw.freeModelsOnly === true,
  };
}

/** Whose AI settings a form edits: the signed-in user's, or the server's. */
export type AiSettingsScope = "user" | "app";

/** Models are someone's own once they have a key for any provider. */
export function hasOwnModels(settings: AiSettings): boolean {
  return providerIds(settings.providers).some(
    (p) => settings.providers[p].apiKeyEncrypted,
  );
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

/** Connections available in the assistant's model picker. */
export function assistantProviders({ settings, freeOnly }: ResolvedAiSettings) {
  return providerIds(settings.providers)
    .filter(
      (id) =>
        settings.providers[id].apiKeyEncrypted &&
        (!freeOnly || id === "openrouter"),
    )
    .map((provider) => ({
      provider,
      label: providerLabel(provider, settings.providers[provider].name),
    }));
}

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
  const providers = {} as AiSettingsView["providers"];
  for (const id of providerIds(settings.providers)) {
    providers[id] = toProviderView(settings.providers[id]);
  }
  return {
    webSearch: toWebSearchView(settings.webSearch),
    providers,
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
  input_modalities?: unknown;
  output_modalities?: unknown;
  capabilities?: {
    image_input?: { supported?: unknown };
    tools?: { supported?: unknown };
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

// OpenAI's bare IDs have no capability flags. Only infer image support
// for known families, while keeping unfamiliar IDs available for text.
const openAiVision = new Set([
  "gpt-4o",
  "gpt-4o-mini",
  "chatgpt-4o-latest",
  "gpt-4-turbo",
  "gpt-4.1",
  "gpt-4.1-mini",
  "gpt-4.1-nano",
  "gpt-5",
  "gpt-5-mini",
  "gpt-5-nano",
  "gpt-5.1",
  "gpt-5.2",
  "gpt-5.4",
  "o1",
  "o3",
  "o4-mini",
]);
const otherOpenAiEndpoints = [
  "whisper",
  "tts",
  "dall-e",
  "sora",
  "babbage",
  "davinci",
  "omni-moderation",
  "text-moderation",
  "computer-use",
  "codex",
  "gpt-image",
  "chatgpt-image",
  "gpt-audio",
  "gpt-realtime",
  "gpt-4o-audio",
  "gpt-4o-mini-audio",
  "gpt-4o-realtime",
  "gpt-4o-mini-realtime",
  "gpt-4o-transcribe",
  "gpt-4o-mini-transcribe",
  "gpt-4o-mini-tts",
  "gpt-4o-search",
  "gpt-4o-mini-search",
  "gpt-3.5-turbo-instruct",
  "o3-deep-research",
  "o4-mini-deep-research",
  "o1-pro",
  "o3-pro",
  "gpt-5-pro",
  "gpt-5.2-pro",
  "gpt-5.4-pro",
  "gpt-5-search-api",
  "gpt-5-codex",
  "gpt-5.1-codex",
  "gpt-5.2-codex",
  "gpt-5.3-codex",
];

function openAiFamily(id: string) {
  const base = id.startsWith("ft:") ? id.split(":")[1] : id;
  return base.replace(/-\d{4}-\d{2}-\d{2}$/, "");
}

/** Prefer the endpoint's metadata over any provider-specific defaults. */
export function classifyModel(
  raw: RawModel,
  provider?: AiProvider,
): AiModelOption | null {
  const id = normalizeModelId(raw.id);
  if (!id) return null;
  const name = optionalString(raw.name, 300);
  const input = stringList(
    raw.architecture?.input_modalities ?? raw.input_modalities,
  );
  const output = stringList(
    raw.architecture?.output_modalities ?? raw.output_modalities,
  );
  const parameters = stringList(raw.supported_parameters);
  const family = provider === "openai" ? openAiFamily(id) : null;
  if (output ? !output.includes("text") : /embed/i.test(id)) return null;
  if (
    !output &&
    family &&
    otherOpenAiEndpoints.some(
      (prefix) => family === prefix || family.startsWith(`${prefix}-`),
    )
  )
    return null;
  const image = raw.capabilities?.image_input?.supported;
  const vision = input
    ? input.includes("image")
    : typeof image === "boolean"
      ? image
      : family !== null && openAiVision.has(family);
  const tools = parameters
    ? parameters.includes("tools")
    : raw.capabilities?.tools?.supported;
  return {
    id,
    name,
    kinds: vision ? ["text", "vision"] : ["text"],
    ...(typeof tools === "boolean" ? { tools } : {}),
    ...(isFreeModelId(id) || isFreePricing(raw.pricing) ? { free: true } : {}),
  };
}

/** Classified, de-duplicated and sorted by id. */
export function classifyModels(
  raws: unknown[],
  provider?: AiProvider,
): AiModelOption[] {
  const byId = new Map<string, AiModelOption>();
  for (const raw of raws) {
    if (!raw || typeof raw !== "object") continue;
    const option = classifyModel(raw as RawModel, provider);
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
