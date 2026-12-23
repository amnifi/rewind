"use client";

import {
  BellIcon,
  CheckIcon,
  DownloadIcon,
  MonitorSmartphoneIcon,
  SendIcon,
  ShareIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  deletePushSubscription,
  sendTestPush,
} from "@/app/app/(settings)/settings/push-actions";
import { failureText } from "@/components/app/inline-error";
import { StatusPill } from "@/components/brand/primitives";
import {
  SettingsCard,
  SettingsRow,
} from "@/components/settings/settings-panels";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import { useDevice, useInstallPrompt } from "./device";
import { subscribeToPush } from "./push-subscribe";

const controlClass = "h-10 md:h-9";

export function AppSettings({ vapidKey }: { vapidKey: string | null }) {
  const device = useDevice();

  return (
    <SettingsCard>
      {device ? (
        <>
          <InstallRow standalone={device.standalone} ios={device.ios} />
          <PushRow
            vapidKey={vapidKey}
            supported={device.push}
            // iOS only delivers push to apps added to the Home Screen.
            needsInstall={device.ios && !device.standalone}
          />
        </>
      ) : (
        <AppSettingsRowsSkeleton />
      )}
    </SettingsCard>
  );
}

function InstallRow({
  standalone,
  ios,
}: {
  standalone: boolean;
  ios: boolean;
}) {
  const install = useInstallPrompt();

  if (standalone) {
    return (
      <SettingsRow
        icon={MonitorSmartphoneIcon}
        tone="indigo"
        title="Install"
        description="You're using the installed app."
      >
        <StatusPill tone="success" icon={CheckIcon}>
          Installed
        </StatusPill>
      </SettingsRow>
    );
  }
  if (install) {
    return (
      <SettingsRow
        icon={MonitorSmartphoneIcon}
        tone="indigo"
        title="Install the app"
        description="Open Rewind from your home screen or dock, in its own window."
      >
        <Button
          className={controlClass}
          onClick={async () => {
            if (await install()) toast.success("Rewind installed");
          }}
        >
          <DownloadIcon />
          Install
        </Button>
      </SettingsRow>
    );
  }
  return (
    <SettingsRow
      icon={MonitorSmartphoneIcon}
      tone="indigo"
      title="Install"
      description={
        ios ? (
          <>
            Tap <ShareIcon className="inline size-4 align-text-bottom" /> Share,
            then <span className="font-medium">Add to Home Screen</span>.
          </>
        ) : (
          "Use your browser's menu to install Rewind as an app."
        )
      }
    />
  );
}

function PushRow({
  vapidKey,
  supported,
  needsInstall,
}: {
  vapidKey: string | null;
  supported: boolean;
  needsInstall: boolean;
}) {
  const [subscription, setSubscription] = useState<PushSubscription | null>(
    null,
  );
  const [permission, setPermission] = useState<NotificationPermission | null>(
    null,
  );
  const [pending, setPending] = useState<"toggle" | "test" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const available = Boolean(vapidKey) && supported && !needsInstall;

  useEffect(() => {
    if (!available) return;
    setPermission(Notification.permission);
    navigator.serviceWorker.ready
      .then((registration) => registration.pushManager.getSubscription())
      .then(setSubscription)
      .catch(() => {});
  }, [available]);

  async function enable() {
    if (!vapidKey) return;
    const created = await subscribeToPush(vapidKey);
    setPermission(Notification.permission);
    if (!created) return;
    setSubscription(created);
    toast.success("Notifications on for this device");
  }

  async function disable() {
    if (!subscription) return;
    await deletePushSubscription(subscription.endpoint);
    await subscription.unsubscribe();
    setSubscription(null);
    toast.success("Notifications off for this device");
  }

  async function toggle(on: boolean) {
    setPending("toggle");
    setError(null);
    try {
      await (on ? enable() : disable());
    } catch (error) {
      setError(
        failureText(
          on
            ? "Couldn't turn on notifications"
            : "Couldn't turn off notifications",
          error,
        ),
      );
    } finally {
      setPending(null);
    }
  }

  async function test() {
    setPending("test");
    setError(null);
    try {
      await sendTestPush();
    } catch (error) {
      setError(failureText("Couldn't send a test", error));
    } finally {
      setPending(null);
    }
  }

  const description = !vapidKey
    ? "Push notifications aren't set up on this server."
    : !supported
      ? "This browser can't receive push notifications."
      : needsInstall
        ? "Add Rewind to your Home Screen first, then turn them on from the app."
        : permission === "denied"
          ? "Notifications are blocked. Allow them in your browser's site settings."
          : "Revisions and team invitations, on this device.";

  return (
    <SettingsRow
      icon={BellIcon}
      tone="pink"
      title="Notifications"
      description={description}
      error={error}
    >
      {available && permission !== "denied" ? (
        <>
          {subscription ? (
            <Button
              variant="outline"
              className={controlClass}
              disabled={pending !== null}
              onClick={test}
            >
              {pending === "test" ? <Spinner /> : <SendIcon />}
              Send test
            </Button>
          ) : null}
          {pending === "toggle" ? <Spinner /> : null}
          <Switch
            aria-label="Push notifications"
            checked={subscription !== null}
            disabled={pending !== null || permission === null}
            onCheckedChange={toggle}
          />
        </>
      ) : null}
    </SettingsRow>
  );
}

/** Placeholder rows shaped like the install and notification rows. */
export function AppSettingsRowsSkeleton() {
  return (
    <>
      {[0, 1].map((row) => (
        <div key={row} className="flex min-h-13 items-center gap-3 px-4 py-3">
          <Skeleton className="size-7.5 shrink-0 rounded-[0.625rem]" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-3.5 w-64 max-w-full" />
          </div>
        </div>
      ))}
    </>
  );
}
