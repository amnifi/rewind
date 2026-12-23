import {
  type AiModelOption,
  type AiProvider,
  classifyClaudeModels,
  classifyModels,
  isFreeModelId,
} from "@/lib/ai-settings";
import { type OutboundTrust, outboundFetch } from "@/lib/outbound";

const TIMEOUT_MS = 15_000;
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
  return classifyModels(models);
}

/**
 * The provider's models, sorted into the pickers. Claude needs a key to list
 * anything; an OpenAI-compatible server may answer without one.
 */
export async function listProviderModels(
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
  return listCompatibleModels(baseUrl, apiKey, trust);
}

const FREE_CACHE_MS = 10 * 60_000;
const freeCache = new Map<string, { ids: Set<string>; at: number }>();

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
  const cached = freeCache.get(baseUrl);
  if (cached && Date.now() - cached.at < FREE_CACHE_MS) {
    return cached.ids.has(model);
  }
  try {
    const models = await listCompatibleModels(baseUrl, apiKey, trust);
    const ids = new Set(models.filter((m) => m.free).map((m) => m.id));
    freeCache.set(baseUrl, { ids, at: Date.now() });
    return ids.has(model);
  } catch {
    return isFreeModelId(model);
  }
}
