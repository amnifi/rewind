"use server";

import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";

const input = z.object({
  agentId: z.string().min(1).max(200),
  code: z.string().trim().min(1).max(32),
  action: z.enum(["approve", "deny"]),
});

/** Approve or deny an agent's pending request with the code it showed. */
export async function respondToAgent(
  raw: z.input<typeof input>,
): Promise<{ ok: true } | { error: string }> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { error: "Enter the code the agent showed." };
  const { agentId, code, action } = parsed.data;
  try {
    await auth.api.approveCapability({
      headers: await headers(),
      body: { agent_id: agentId, user_code: code, action },
    });
    return { ok: true };
  } catch (error) {
    if (error instanceof APIError) {
      return { error: error.message || "That didn't work. Try again." };
    }
    throw error;
  }
}
