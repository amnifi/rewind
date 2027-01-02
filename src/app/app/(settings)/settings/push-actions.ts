"use server";

import { and, eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { pushSubscription } from "@/db/schema";
import { sendPush, vapidPublicKey } from "@/lib/push";
import { getCurrentSession, getCurrentUser } from "@/lib/session";

import { updateTimeZone } from "@/lib/time-zone";

// The server POSTs to whatever endpoint is stored, so only the browsers'
// push services are accepted; anything else could aim it at internal hosts.
const pushHosts = [
  "fcm.googleapis.com",
  // Chrome still hands out the legacy GCM host for FCM subscriptions.
  "jmt17.google.com",
  "updates.push.services.mozilla.com",
  ".push.apple.com",
  ".notify.windows.com",
];

const subscriptionSchema = z.object({
  endpoint: z.url({ protocol: /^https$/ }).refine((value) => {
    const host = new URL(value).hostname;
    return pushHosts.some((allowed) =>
      allowed.startsWith(".") ? host.endsWith(allowed) : host === allowed,
    );
  }),
  keys: z.object({ p256dh: z.string().min(1), auth: z.string().min(1) }),
});

/** Stores (or moves to the current session) this browser's subscription. */
export async function savePushSubscription(input: unknown, zone?: string) {
  const { user, session } = await getCurrentSession();
  // An admin viewing as someone keeps their own device's notifications.
  if (session.impersonatedBy || !vapidPublicKey()) return false;
  const parsed = subscriptionSchema.safeParse(input);
  if (!parsed.success) {
    // Host only: the full endpoint is a delivery credential.
    const endpoint = (input as { endpoint?: unknown } | null)?.endpoint;
    console.warn("Rejected push subscription", {
      host: URL.canParse(String(endpoint))
        ? new URL(String(endpoint)).host
        : null,
      issues: parsed.error.issues.map((issue) => issue.path.join(".")),
    });
    return false;
  }
  const { endpoint, keys } = parsed.data;
  const owner = { userId: user.id, sessionId: session.id, ...keys };
  await db
    .insert(pushSubscription)
    .values({ endpoint, ...owner })
    .onConflictDoUpdate({ target: pushSubscription.endpoint, set: owner });
  if (zone && (await updateTimeZone(user.id, zone))) refresh();
  return true;
}

export async function deletePushSubscription(endpoint: string) {
  const user = await getCurrentUser();
  await db
    .delete(pushSubscription)
    .where(
      and(
        eq(pushSubscription.endpoint, z.string().parse(endpoint)),
        eq(pushSubscription.userId, user.id),
      ),
    );
}

export async function sendTestPush() {
  const user = await getCurrentUser();
  await sendPush(user.id, {
    title: "Notifications are on",
    body: "You'll hear about revisions and team invitations.",
    url: "/app/settings",
    tag: "test",
  });
}

/** The key browsers subscribe with, for prompts outside Settings. */
export async function getVapidKey() {
  return vapidPublicKey();
}
