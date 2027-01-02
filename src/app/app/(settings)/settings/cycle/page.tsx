import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { CycleSettingsForm } from "@/components/settings/cycle-settings";
import {
  SettingsSection,
  SettingsTitle,
} from "@/components/settings/settings-panels";
import { Skeleton } from "@/components/ui/skeleton";
import { getCycleHome } from "@/lib/cycle-shares";
import { getCycleSettings } from "@/lib/cycles";
import { getCurrentUser } from "@/lib/session";

export const metadata: Metadata = { title: "Cycle settings" };

export default function CycleSettingsPage() {
  return (
    <div className="flex w-full min-w-0 flex-col gap-7 sm:gap-8">
      <SettingsTitle
        title="Cycle"
        description="Manage your check-ins and the lengths used for cycle predictions."
      />
      <Suspense fallback={<CycleSettingsSkeleton />}>
        <PersonalSettings />
      </Suspense>
    </div>
  );
}

async function PersonalSettings() {
  const user = await getCurrentUser();
  if (!(await getCycleHome(user.id)).ownTracking) redirect("/app/settings");
  const settings = await getCycleSettings(user.id);
  return (
    <CycleSettingsForm key={JSON.stringify(settings)} settings={settings} />
  );
}

function CycleSettingsSkeleton() {
  return (
    <div className="flex flex-col gap-7 sm:gap-8">
      <SettingsSection title="Notifications">
        <Skeleton className="h-36 rounded-3xl" />
      </SettingsSection>
      <SettingsSection title="Typical lengths">
        <Skeleton className="h-64 rounded-3xl" />
        <Skeleton className="h-4 w-3/4" />
      </SettingsSection>
      <Skeleton className="h-12 w-full rounded-full sm:w-36 sm:self-end" />
    </div>
  );
}
