"use client";

import { useEffect } from "react";
import { savePushSubscription } from "@/app/app/(settings)/settings/push-actions";

/**
 * Re-saves this browser's push subscription on each app load. It ties the
 * subscription to the current session after signing in again (signing out
 * deletes it server-side), and picks up one the browser rotated.
 */
export function PushSync() {
  useEffect(() => {
    if (
      !("serviceWorker" in navigator) ||
      !("Notification" in window) ||
      Notification.permission !== "granted"
    ) {
      return;
    }
    navigator.serviceWorker.ready
      .then((registration) => registration.pushManager.getSubscription())
      .then((subscription) => {
        if (subscription)
          return savePushSubscription(
            subscription.toJSON(),
            Intl.DateTimeFormat().resolvedOptions().timeZone,
          );
      })
      .catch(() => {});
  }, []);

  return null;
}
