"use client";

import { getVapidKey } from "@/app/app/(settings)/settings/push-actions";
import { readDevice } from "@/components/pwa/device";
import { subscribeToPush } from "@/components/pwa/push-subscribe";
import { toast } from "@/components/ui/toast";

let asked = false;

/**
 * After the first reminder with a time: offer to turn notifications on for
 * this device, since that's when they start to matter. The browser's
 * permission prompt needs a tap, so it hangs off the toast's button. Once per
 * page load at most, and never when already decided.
 */
export async function offerPush() {
  if (asked) return;
  const device = readDevice();
  // Safari on iPhone has no Notification API until Rewind is installed.
  if (device.ios && !device.standalone) {
    asked = true;
    toast.info("Add Rewind to your Home Screen for revisions", {
      description:
        "iPhone only delivers notifications to installed apps: Share, then Add to Home Screen.",
    });
    return;
  }
  if (!device.push || Notification.permission !== "default") return;
  asked = true;
  const key = await getVapidKey().catch(() => null);
  if (!key) return;
  toast.info("Get notified when it's due?", {
    description: "Turn on notifications for this device.",
    action: {
      label: "Turn on",
      onClick: async () => {
        try {
          if (await subscribeToPush(key)) {
            toast.success("Notifications on for this device");
          }
        } catch (error) {
          toast.failed("Couldn't turn on notifications", error);
        }
      },
    },
  });
}
