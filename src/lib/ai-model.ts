import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { LanguageModel } from "ai";
import type { AiTarget } from "@/lib/ai-target";
import { outboundFetch } from "@/lib/outbound";

/**
 * Server-only: an AI SDK model for one of the user's jobs. Claude goes
 * through Anthropic's own API; anything else speaks the OpenAI API at the
 * endpoint the user saved.
 */
export function languageModel(target: AiTarget): LanguageModel {
  if (target.provider === "anthropic") {
    return createAnthropic({
      baseURL: `${target.baseUrl}/v1`,
      apiKey: target.apiKey,
      fetch: outboundFetch(target.trust),
    })(target.model);
  }
  return createOpenAICompatible({
    name: target.provider,
    baseURL: target.baseUrl,
    apiKey: target.apiKey,
    fetch: outboundFetch(target.trust),
  })(target.model);
}
