import type { UIMessage } from "ai";
import { isFreeModel } from "./ai-models";
import {
  type AiModelChoice,
  type AiProvider,
  chatHasImages,
  defaultChatModel,
  type ResolvedAiSettings,
} from "./ai-settings";
import type { OutboundTrust } from "./outbound";
import { decryptString, SecretboxDecryptError } from "./secretbox";

export function trustOf(fromApp: boolean): OutboundTrust {
  return fromApp ? "admin" : "user";
}

export type AiTarget = {
  provider: AiProvider;
  baseUrl: string;
  apiKey: string;
  model: string;
  trust: OutboundTrust;
};

/** The entire history is sent on each turn, including tool continuations. */
export function chatChoice(
  { settings }: ResolvedAiSettings,
  messages: UIMessage[],
  picked?: AiModelChoice | null,
) {
  return picked ?? defaultChatModel(settings.models, chatHasImages(messages));
}

/** Resolve one choice only. A broken credential must never reroute a conversation. */
export async function resolveTarget(
  { settings, fromApp, freeOnly }: ResolvedAiSettings,
  { provider, model }: AiModelChoice,
): Promise<AiTarget | null> {
  const connection = settings.providers[provider];
  if (
    !model ||
    !connection?.apiKeyEncrypted ||
    (freeOnly && provider !== "openrouter")
  )
    return null;
  let apiKey: string;
  try {
    apiKey = decryptString(connection.apiKeyEncrypted);
  } catch (error) {
    if (error instanceof SecretboxDecryptError) return null;
    throw error;
  }
  const { baseUrl } = connection;
  const trust = trustOf(fromApp.models);
  if (freeOnly && !(await isFreeModel(baseUrl, apiKey, model, trust)))
    return null;
  return { provider, baseUrl, apiKey, model, trust };
}
