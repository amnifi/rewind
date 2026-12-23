"use server";

import { APIError } from "better-auth/api";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { disconnectApp } from "@/lib/connections";
import { getCurrentSession } from "@/lib/session";

const PAGE = "/app/settings/account";

export async function disconnectAppAction(consentId: string) {
  const { user } = await getCurrentSession();
  const result = await disconnectApp(user.id, consentId);
  revalidatePath(PAGE);
  return result;
}

export async function revokeAgentAction(agentId: string) {
  await getCurrentSession();
  try {
    await auth.api.revokeAgent({
      headers: await headers(),
      body: { agent_id: agentId },
    });
  } catch (error) {
    if (error instanceof APIError) return { error: error.message };
    throw error;
  }
  revalidatePath(PAGE);
  return { ok: true as const };
}
