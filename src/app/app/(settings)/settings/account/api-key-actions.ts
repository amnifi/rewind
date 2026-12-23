"use server";

import { APIError } from "better-auth/api";
import { revalidatePath } from "next/cache";
import {
  type ApiKeyAccess,
  type ApiKeyLifetime,
  createApiKey,
  revokeApiKey,
} from "@/lib/api-keys";
import { IMPERSONATING_MESSAGE } from "@/lib/impersonation";
import { getCurrentSession } from "@/lib/session";

const PAGE = "/app/settings/account";

export async function createApiKeyAction(input: {
  name: string;
  access: ApiKeyAccess;
  expiresInDays: ApiKeyLifetime;
}) {
  const { user, session } = await getCurrentSession();
  if (session.impersonatedBy) return { error: IMPERSONATING_MESSAGE };
  try {
    const result = await createApiKey(user.id, input);
    if ("error" in result) return result;
    revalidatePath(PAGE);
    return result;
  } catch (error) {
    if (error instanceof APIError) return { error: error.message };
    throw error;
  }
}

export async function revokeApiKeyAction(keyId: string) {
  const { user, session } = await getCurrentSession();
  if (session.impersonatedBy) return { error: IMPERSONATING_MESSAGE };
  const result = await revokeApiKey(user.id, keyId);
  revalidatePath(PAGE);
  return result;
}
