import { and, eq, gt, inArray } from "drizzle-orm";
import { sendNotification } from "web-push";
import { db } from "@/db";
import { pushSubscription, session } from "@/db/schema";

/** What the service worker (public/sw.js) shows. */
export type PushMessage = {
  title: string;
  body: string;
  /** In-app path opened when the notification is clicked. */
  url: string;
  /** Notifications sharing a tag replace each other. */
  tag?: string;
  /** Adds Done and Snooze buttons that act on this reminder. */
  reminderId?: string;
};

const publicKey = process.env.VAPID_PUBLIC_KEY;
const privateKey = process.env.VAPID_PRIVATE_KEY;
const subject = process.env.VAPID_SUBJECT;

// No VAPID keys (local dev without push): subscribing is offered nowhere and
// sends are skipped.
const vapidDetails =
  publicKey && privateKey && subject
    ? { publicKey, privateKey, subject }
    : null;

/** The key browsers subscribe with, or null when push isn't configured. */
export function vapidPublicKey() {
  return vapidDetails?.publicKey ?? null;
}

/** Sends to every live device of the user; resolves to how many took it. */
export async function sendPush(
  userId: string,
  message: PushMessage,
  ttlSeconds = 60 * 60 * 24,
) {
  if (!vapidDetails) return 0;
  // Only devices whose session is still live; expired ones are signed out.
  const rows = await db
    .select({
      endpoint: pushSubscription.endpoint,
      p256dh: pushSubscription.p256dh,
      auth: pushSubscription.auth,
    })
    .from(pushSubscription)
    .innerJoin(session, eq(session.id, pushSubscription.sessionId))
    .where(
      and(
        eq(pushSubscription.userId, userId),
        gt(session.expiresAt, new Date()),
      ),
    );
  const payload = JSON.stringify(message);
  const gone: string[] = [];
  let delivered = 0;
  await Promise.all(
    rows.map(async ({ endpoint, p256dh, auth }) => {
      try {
        await sendNotification({ endpoint, keys: { p256dh, auth } }, payload, {
          vapidDetails,
          TTL: ttlSeconds,
        });
        delivered += 1;
      } catch (error) {
        // 404/410: the browser dropped the subscription (permission revoked,
        // site data cleared). Anything else may be temporary.
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) gone.push(endpoint);
        else console.error(`[push] failed to send to ${endpoint}`, error);
      }
    }),
  );
  if (gone.length > 0) {
    await db
      .delete(pushSubscription)
      .where(inArray(pushSubscription.endpoint, gone));
  }
  return delivered;
}

/** Fire and forget: callers don't wait, and a failed send is only logged. */
export function queuePush(userId: string, message: PushMessage) {
  sendPush(userId, message).catch((error) => {
    console.error(`[push] failed to notify ${userId}`, error);
  });
}
