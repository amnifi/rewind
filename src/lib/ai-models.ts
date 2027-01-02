import { createHash } from "node:crypto";
import {
  type AiModelOption,
  type AiProvider,
  classifyClaudeModels,
  classifyModels,
  isFreeModelId,
} from "@/lib/ai-settings";
import { type OutboundTrust, outboundFetch } from "@/lib/outbound";

const TIMEOUT_MS = 6_000;
const ANTHROPIC_VERSION = "2023-06-01";

export class AiModelsError extends Error {}

async function getList(
  url: string,
  headers: Record<string, string>,
  trust: OutboundTrust,
): Promise<unknown[] | null> {
  const response = await outboundFetch(trust)(url, {
    headers: { Accept: "application/json", ...headers },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new AiModelsError("The provider rejected the API key.");
    }
    return null;
  }
  const body = (await response.json().catch(() => null)) as {
    data?: unknown;
  } | null;
  return Array.isArray(body?.data) ? body.data : null;
}

/** Anthropic's models, newest first, as the API lists them. */
async function listClaudeModels(
  baseUrl: string,
  apiKey: string,
  trust: OutboundTrust,
): Promise<AiModelOption[]> {
  let models: unknown[] | null;
  try {
    models = await getList(
      `${baseUrl}/v1/models?limit=1000`,
      {
        "x-api-key": apiKey,
        "anthropic-version": ANTHROPIC_VERSION,
      },
      trust,
    );
  } catch (error) {
    if (error instanceof AiModelsError) {
      throw new AiModelsError("Anthropic rejected the API key.");
    }
    throw new AiModelsError("Couldn't reach Anthropic.");
  }
  if (!models) throw new AiModelsError("Anthropic didn't return a model list.");
  return classifyClaudeModels(
    models.filter((m): m is object => !!m && typeof m === "object"),
  );
}

/**
 * An OpenAI-compatible provider's models, sorted into the text and vision
 * pickers (`GET /models`, the OpenAI-compatible listing).
 */
async function listCompatibleModels(
  provider: AiProvider,
  baseUrl: string,
  apiKey: string | null,
  trust: OutboundTrust,
): Promise<AiModelOption[]> {
  const headers: Record<string, string> = apiKey
    ? { Authorization: `Bearer ${apiKey}` }
    : {};
  let models: unknown[] | null;
  try {
    models = await getList(`${baseUrl}/models`, headers, trust);
  } catch (error) {
    if (error instanceof AiModelsError) throw error;
    throw new AiModelsError("Couldn't reach the provider. Check the base URL.");
  }
  if (!models) {
    throw new AiModelsError(
      "The provider didn't return a model list. Check the base URL.",
    );
  }
  return classifyModels(models, provider);
}

/**
 * The provider's models, sorted into the pickers. Claude needs a key to list
 * anything; an OpenAI-compatible server may answer without one.
 */
async function fetchModels(
  provider: AiProvider,
  baseUrl: string,
  apiKey: string | null,
  trust: OutboundTrust,
): Promise<AiModelOption[]> {
  if (provider === "anthropic") {
    if (!apiKey) {
      throw new AiModelsError("Enter an Anthropic API key to list models.");
    }
    return listClaudeModels(baseUrl, apiKey, trust);
  }
  if (provider === "openai" && !apiKey)
    throw new AiModelsError("Enter an OpenAI API key to list models.");
  return listCompatibleModels(provider, baseUrl, apiKey, trust);
}

// Limit outbound discovery across concurrent pickers and settings requests.
// Identical lookups share a promise, including while waiting for a slot.
const MAX_ACTIVE = 3;
const MAX_ENTRIES = 128;
const CACHE_MS = 5 * 60_000;
const queue: Array<() => void> = [];
let active = 0;
const listings = new Map<
  string,
  { expires: number; result: Promise<AiModelOption[]> }
>();

async function limited(fetchList: () => Promise<AiModelOption[]>) {
  if (active >= MAX_ACTIVE) {
    if (queue.length >= MAX_ENTRIES)
      throw new AiModelsError("Model discovery is busy. Try again shortly.");
    await new Promise<void>((resolve) => queue.push(resolve));
  } else active++;
  try {
    return await fetchList();
  } finally {
    const next = queue.shift();
    if (next) next();
    else active--;
  }
}

export function listProviderModels(
  provider: AiProvider,
  baseUrl: string,
  apiKey: string | null,
  trust: OutboundTrust,
  refresh = false,
) {
  // Scope by credential and trust as well as endpoint. Never store raw keys in cache keys.
  const key = createHash("sha256")
    .update(JSON.stringify([provider, baseUrl, trust, apiKey]))
    .digest("hex");
  const cached = listings.get(key);
  if (
    cached &&
    (cached.expires === Infinity || (!refresh && cached.expires > Date.now()))
  )
    return cached.result;
  listings.delete(key);
  if (listings.size >= MAX_ENTRIES) {
    for (const [id, entry] of listings) {
      if (entry.expires !== Infinity) {
        listings.delete(id);
        break;
      }
    }
    if (listings.size >= MAX_ENTRIES)
      return Promise.reject(
        new AiModelsError("Model discovery is busy. Try again shortly."),
      );
  }
  const result = limited(() => fetchModels(provider, baseUrl, apiKey, trust));
  const entry = { expires: Infinity, result };
  listings.set(key, entry);
  result.then(
    () => {
      entry.expires = Date.now() + CACHE_MS;
    },
    () => listings.delete(key),
  );
  return result;
}

/**
 * Whether a model costs nothing on an OpenAI-compatible endpoint, from its
 * listed prices. The listing is kept for a few minutes, since this is asked
 * on every request that runs on free-only settings. If the listing can't be
 * had, only OpenRouter's `:free` variants count.
 */
export async function isFreeModel(
  baseUrl: string,
  apiKey: string | null,
  model: string,
  trust: OutboundTrust,
): Promise<boolean> {
  try {
    const models = await listProviderModels(
      "openrouter",
      baseUrl,
      apiKey,
      trust,
    );
    return models.some((option) => option.id === model && option.free === true);
  } catch {
    return isFreeModelId(model);
  }
}
