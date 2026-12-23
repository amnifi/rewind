"use server";

import { revalidatePath } from "next/cache";
import { setAppAiShared } from "@/lib/ai";
import { setSignupEnabled } from "@/lib/app-settings";
import { presenceFor } from "@/lib/presence";
import { requireAdmin } from "@/lib/session";
import { setUserVerified } from "@/lib/user-verification";

export async function updateSignupEnabled(enabled: boolean) {
  await requireAdmin();
  await setSignupEnabled(enabled === true);
  revalidatePath("/app/admin");
}

export async function updateAiShared(shared: boolean) {
  await requireAdmin();
  await setAppAiShared(shared === true);
  revalidatePath("/app/admin/ai");
  revalidatePath("/app/settings/ai");
}

/** Verify or unverify someone; unverifying also signs them out everywhere. */
export async function updateUserVerified(userId: string, verified: boolean) {
  const session = await requireAdmin();
  if (typeof userId !== "string" || !userId) return { error: "Pick a user." };
  if (userId === session.user.id) {
    return { error: "You can't change your own verification." };
  }
  const result = await setUserVerified(userId, verified === true);
  revalidatePath("/app/admin");
  return result;
}

/** Online status and last seen for a page of users, hidden or not. */
export async function getUsersPresence(userIds: string[]) {
  await requireAdmin();
  if (!Array.isArray(userIds)) return {};
  const ids = userIds
    .filter((id): id is string => typeof id === "string" && id.length > 0)
    .slice(0, 100);
  return presenceFor(ids, { admin: true });
}
