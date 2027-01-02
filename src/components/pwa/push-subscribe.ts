"use client";

import { savePushSubscription } from "@/app/app/(settings)/settings/push-actions";

/** VAPID keys are base64url; subscribe() wants raw bytes. */
function base64UrlToBytes(value: string) {
  const base64 = (value + "=".repeat((4 - (value.length % 4)) % 4))
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
}

/**
 * Asks for notification permission and registers this browser for push.
 * Resolves to the subscription, or null when permission wasn't given.
 */
export async function subscribeToPush(vapidKey: string) {
  const result = await Notification.requestPermission();
  if (result !== "granted") return null;
  const registration = await navigator.serviceWorker.ready;
  const created = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: base64UrlToBytes(vapidKey),
  });
  if (
    !(await savePushSubscription(
      created.toJSON(),
      Intl.DateTimeFormat().resolvedOptions().timeZone,
    ))
  ) {
    await created.unsubscribe();
    throw new Error("This device couldn't be registered.");
  }
  return created;
}
