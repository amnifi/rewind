"use server";

import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { setShowOnline, teamPresence, touchPresence } from "@/lib/presence";
import { getCurrentUser } from "@/lib/session";

/** The open app reporting in. Quiet when signed out or viewing as someone. */
export async function presenceHeartbeat() {
  const current = await auth.api
    .getSession({ headers: await headers() })
    .catch(() => null);
  if (!current || current.session.impersonatedBy) return;
  await touchPresence(current.user.id);
}

/** "Show when I'm online": whether teammates see status and last seen. */
export async function updateShowOnline(show: boolean) {
  const user = await getCurrentUser();
  await setShowOnline(user.id, show === true);
}

/** Fresh status for the members of an organization the user belongs to. */
export async function teamPresenceAction(organizationId: string) {
  const user = await getCurrentUser();
  if (typeof organizationId !== "string" || !organizationId) return null;
  return teamPresence(organizationId, user);
}
