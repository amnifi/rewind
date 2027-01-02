"use server";

import { setShowOnline } from "@/lib/presence";
import { getCurrentUser } from "@/lib/session";

/** "Show when I'm online": whether teammates see status and last seen. */
export async function updateShowOnline(show: boolean) {
  const user = await getCurrentUser();
  await setShowOnline(user.id, show === true);
}
