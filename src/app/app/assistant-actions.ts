"use server";

import { z } from "zod";
import { getEffectiveAiSettings } from "@/lib/ai";
import { AiModelsError, listProviderModels } from "@/lib/ai-models";
import {
  type AiProvider,
  assistantProviders,
  defaultChatModel,
} from "@/lib/ai-settings";
import { trustOf } from "@/lib/ai-target";
import {
  type ChatSummary,
  deleteChat,
  getChat,
  listChats,
  type SavedChat,
  stopChatQuestions,
} from "@/lib/assistant-chats";
import { decryptString } from "@/lib/secretbox";
import { getCurrentSession } from "@/lib/session";

const idSchema = z.string().uuid();

/** The signed-in user, unless an admin is viewing as them: chats are private. */
async function owner() {
  const { user, session } = await getCurrentSession();
  return session.impersonatedBy ? null : user;
}

/** The caller's saved assistant chats, newest first. */
export async function listAssistantChats(): Promise<ChatSummary[]> {
  const user = await owner();
  return user ? listChats(user.id) : [];
}

export async function loadAssistantChat(id: string): Promise<SavedChat | null> {
  const user = await owner();
  const parsed = idSchema.safeParse(id);
  if (!user || !parsed.success) return null;
  return getChat(user.id, parsed.data);
}

/** Saves the questions the user stopped, so they stay stopped. */
export async function stopAssistantQuestions(
  id: string,
  toolCallIds: string[],
): Promise<void> {
  const user = await owner();
  const parsed = idSchema.safeParse(id);
  const calls = z
    .array(z.string().min(1).max(200))
    .max(20)
    .safeParse(toolCallIds);
  if (!user || !parsed.success || !calls.success) return;
  await stopChatQuestions(user.id, parsed.data, calls.data);
}

export async function deleteAssistantChat(id: string): Promise<boolean> {
  const user = await owner();
  const parsed = idSchema.safeParse(id);
  if (!user || !parsed.success) return false;
  await deleteChat(user.id, parsed.data);
  return true;
}

export type AssistantListings = {
  fallback: { provider: AiProvider; model: string } | null;
  providers: {
    provider: AiProvider;
    label: string;
    listing: Promise<{
      models: { id: string; name: string | null }[];
      error?: string;
    }>;
  }[];
};

/** Stream each listing separately so a slow connection can't hold up the picker. */
export async function listAssistantModels(
  hasImages = false,
): Promise<AssistantListings> {
  const user = await owner();
  if (!user) return { fallback: null, providers: [] };
  const resolved = await getEffectiveAiSettings(user.id);
  const { settings, fromApp, freeOnly } = resolved;
  async function load(provider: AiProvider) {
    const { baseUrl, apiKeyEncrypted } = settings.providers[provider];
    try {
      const models = await listProviderModels(
        provider,
        baseUrl,
        apiKeyEncrypted ? decryptString(apiKeyEncrypted) : null,
        trustOf(fromApp.models),
      );
      return {
        models: models
          .filter(
            (m) =>
              m.kinds.includes("text") &&
              m.tools !== false &&
              (!freeOnly || m.free),
          )
          .map(({ id, name }) => ({ id, name })),
      };
    } catch (error) {
      return {
        models: [],
        error:
          error instanceof AiModelsError
            ? error.message
            : "Couldn't load models.",
      };
    }
  }
  const providers = assistantProviders(resolved).map((connection) => ({
    ...connection,
    listing: load(connection.provider),
  }));
  const choice = defaultChatModel(settings.models, hasImages === true);
  return {
    fallback:
      choice.model && providers.some((p) => p.provider === choice.provider)
        ? { provider: choice.provider, model: choice.model }
        : null,
    providers,
  };
}
