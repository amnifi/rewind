"use client";

import type { PresencePoll } from "@/app/api/presence/route";
import { toast } from "@/components/ui/toast";
import type { Presence } from "@/lib/presence-time";

let outdated = false;

export async function pollPresence(
  input: PresencePoll,
): Promise<Record<string, Presence> | null> {
  if (outdated) return null;
  const response = await fetch("/api/presence", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-rewind-version": process.env.NEXT_PUBLIC_SW_VERSION ?? "dev",
    },
    body: JSON.stringify(input),
    cache: "no-store",
  });
  if (response.status === 409 && !outdated) {
    outdated = true;
    // Leave drafts intact until the person is ready. Never replay a mutation.
    toast.info("Rewind has been updated", {
      description: "Copy any unsaved changes, then reload to continue.",
      duration: 60000,
      action: { label: "Reload", onClick: () => window.location.reload() },
    });
  }
  if (!response.ok || response.status === 204) return null;
  return response.json();
}
