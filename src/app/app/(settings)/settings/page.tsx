import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import {
  AppSettings,
  AppSettingsRowsSkeleton,
} from "@/components/pwa/app-settings";
import { RevisionSettings } from "@/components/settings/revision-settings";
import { SettingsHubList } from "@/components/settings/settings-nav";
import {
  AppearanceSettings,
  SettingsCard,
  SettingsSection,
  SettingsTitle,
} from "@/components/settings/settings-panels";
import { Skeleton } from "@/components/ui/skeleton";
import { vapidPublicKey } from "@/lib/push";
import { getReminderSettings } from "@/lib/reminder-settings";
import { getCurrentUser } from "@/lib/session";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <div className="flex w-full min-w-0 flex-col gap-7 sm:gap-8">
      {/* On phones this page is the hub: "Settings" and its pages first. */}
      <SettingsTitle
        title={
          <>
            <span className="md:hidden">Settings</span>
            <span className="max-md:hidden">General</span>
          </>
        }
        description="How Rewind looks and behaves on this device."
      />
      <SettingsHubList />

      <SettingsSection
        title="Appearance"
        description="Saved in this browser only."
      >
        <AppearanceSettings />
      </SettingsSection>

      <SettingsSection
        title="App"
        description="Install Rewind and get notified on this device."
      >
        <Suspense fallback={<AppSettingsSkeleton />}>
          <PushAwareAppSettings />
        </Suspense>
      </SettingsSection>

      <SettingsSection
        title="Revision"
        description="How spaced reviews are planned. Saved to your account."
      >
        <Suspense fallback={<RevisionSettingsSkeleton />}>
          <RevisionSettingsData />
        </Suspense>
      </SettingsSection>
    </div>
  );
}

async function PushAwareAppSettings() {
  // Read per request: the key comes from the runtime environment.
  await connection();
  return <AppSettings vapidKey={vapidPublicKey()} />;
}

function AppSettingsSkeleton() {
  return (
    <SettingsCard>
      <AppSettingsRowsSkeleton />
    </SettingsCard>
  );
}

async function RevisionSettingsData() {
  const user = await getCurrentUser();
  return <RevisionSettings initial={await getReminderSettings(user.id)} />;
}

function RevisionSettingsSkeleton() {
  return (
    <SettingsCard>
      <div className="flex flex-col gap-3 px-4 py-3">
        <div className="flex items-center gap-3">
          <Skeleton className="size-7.5 shrink-0 rounded-[0.625rem]" />
          <div className="flex flex-1 flex-col gap-1.5">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3.5 w-64 max-w-full" />
          </div>
        </div>
        <div className="flex flex-col gap-3 sm:ml-10.5">
          <Skeleton className="h-32 rounded-2xl" />
          <div className="grid gap-2 sm:grid-cols-2">
            <Skeleton className="h-20 rounded-2xl" />
            <Skeleton className="h-20 rounded-2xl" />
            <Skeleton className="h-20 rounded-2xl" />
            <Skeleton className="h-20 rounded-2xl" />
          </div>
        </div>
      </div>
      <div className="flex items-center gap-3 px-4 py-3">
        <Skeleton className="size-7.5 shrink-0 rounded-[0.625rem]" />
        <div className="flex flex-1 flex-col gap-1.5">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-3.5 w-72 max-w-full" />
        </div>
      </div>
    </SettingsCard>
  );
}
