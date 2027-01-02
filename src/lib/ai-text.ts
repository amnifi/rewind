import type { AiTarget } from "@/lib/ai-target";
import { type OutboundTrust, outboundFetch } from "@/lib/outbound";

const TIMEOUT_MS = 60_000;
const MAX_TOKENS = 4096;
const ANTHROPIC_VERSION = "2023-06-01";

export class AiTextError extends Error {}

/** The provider answered, but with an error status. */
class AiStatusError extends AiTextError {
  constructor(readonly status: number) {
    super(`The AI provider answered ${status}.`);
  }
}

// A cut-off answer would replace the whole passage with part of it.
function truncated() {
  return new AiTextError(
    "The AI's answer was cut off before the end. Try a shorter passage.",
  );
}

type Prompt = { system: string; user: string };

export type TextOptions = {
  maxTokens?: number;
  /** Stops the request early, e.g. when the browser gave up on it. */
  signal?: AbortSignal;
  /**
   * Return a cut-off or empty answer as it is instead of failing: a
   * suggestion can stop mid-sentence, and "nothing to add" is an answer.
   */
  partial?: boolean;
};

async function post(
  trust: OutboundTrust,
  url: string,
  headers: Record<string, string>,
  body: unknown,
  signal?: AbortSignal,
): Promise<unknown> {
  let response: Response;
  try {
    response = await outboundFetch(trust)(url, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...headers,
      },
      body: JSON.stringify(body),
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)])
        : AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch {
    throw new AiTextError("Couldn't reach the AI provider.");
  }
  if (response.status === 401 || response.status === 403) {
    throw new AiTextError("The AI provider rejected the API key.");
  }
  if (response.status === 429) {
    throw new AiTextError("The AI provider is rate limiting. Try again soon.");
  }
  if (!response.ok) {
    throw new AiStatusError(response.status);
  }
  return response.json().catch(() => null);
}

async function claudeText(
  target: AiTarget,
  prompt: Prompt,
  options: TextOptions,
): Promise<string> {
  const body = (await post(
    target.trust,
    `${target.baseUrl}/v1/messages`,
    { "x-api-key": target.apiKey, "anthropic-version": ANTHROPIC_VERSION },
    {
      model: target.model,
      max_tokens: options.maxTokens ?? MAX_TOKENS,
      system: prompt.system,
      messages: [{ role: "user", content: prompt.user }],
    },
    options.signal,
  )) as {
    content?: { type?: string; text?: unknown }[];
    stop_reason?: unknown;
  } | null;
  if (body?.stop_reason === "max_tokens" && !options.partial) {
    throw truncated();
  }
  return (body?.content ?? [])
    .filter((block) => block.type === "text" && typeof block.text === "string")
    .map((block) => block.text as string)
    .join("");
}

function isOpenRouter(baseUrl: string) {
  try {
    return new URL(baseUrl).hostname === "openrouter.ai";
  } catch {
    return false;
  }
}

async function compatibleText(
  target: AiTarget,
  prompt: Prompt,
  options: TextOptions,
): Promise<string> {
  const url = `${target.baseUrl}/chat/completions`;
  const headers = { Authorization: `Bearer ${target.apiKey}` };
  const request = {
    model: target.model,
    [target.provider === "openai" ? "max_completion_tokens" : "max_tokens"]:
      options.maxTokens ?? MAX_TOKENS,
    messages: [
      { role: "system", content: prompt.system },
      { role: "user", content: prompt.user },
    ],
  };
  // A text edit needs no thinking: a reasoning model left on its default
  // effort takes many times longer and spends the token limit on reasoning.
  // Models whose reasoning can't be turned off refuse `none`, so those are
  // asked again without it.
  let raw: unknown;
  if (isOpenRouter(target.baseUrl)) {
    try {
      raw = await post(
        target.trust,
        url,
        headers,
        { ...request, reasoning: { effort: "none" } },
        options.signal,
      );
    } catch (error) {
      if (!(error instanceof AiStatusError && error.status === 400)) {
        throw error;
      }
      raw = await post(target.trust, url, headers, request, options.signal);
    }
  } else {
    raw = await post(target.trust, url, headers, request, options.signal);
  }
  const body = raw as {
    choices?: { message?: { content?: unknown }; finish_reason?: unknown }[];
  } | null;
  const choice = body?.choices?.[0];
  if (choice?.finish_reason === "length" && !options.partial) {
    throw truncated();
  }
  const content = choice?.message?.content;
  return typeof content === "string" ? content : "";
}

/** Server-only: one completion from the user's text model. */
export async function generateText(
  target: AiTarget,
  prompt: Prompt,
  options: TextOptions = {},
): Promise<string> {
  const text =
    target.provider === "anthropic"
      ? await claudeText(target, prompt, options)
      : await compatibleText(target, prompt, options);
  if (!text.trim() && !options.partial)
    throw new AiTextError("The AI returned nothing.");
  return text;
}
