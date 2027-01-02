import type { Metadata } from "next";
import { Suspense } from "react";
import { CycleShareMenu } from "@/components/cycles/cycle-share-menu";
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
        description="Manage your cycle preferences and shared notifications."
      />
      <Suspense fallback={<CycleSettingsSkeleton />}>
        <PersonalSettings />
      </Suspense>
    </div>
  );
}

async function PersonalSettings() {
  const user = await getCurrentUser();
  const { ownTracking, sharedWithMe } = await getCycleHome(user.id);
  const settings = ownTracking ? await getCycleSettings(user.id) : null;
  return (
    <>
      {settings && (
        <CycleSettingsForm key={JSON.stringify(settings)} settings={settings} />
      )}
      {sharedWithMe.length > 0 ? (
        <SettingsSection
          title="Shared with you"
          description="Use the options menu to change alerts for periods starting and ending."
        >
          <ul className="divide-y divide-foreground/7 rounded-3xl bg-muted">
            {sharedWithMe.map((share) => (
              <li key={share.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[0.9375rem] font-semibold">
                    {share.owner.name}
                  </p>
                  <p className="text-[0.8125rem] text-muted-foreground">
                    {!share.notify
                      ? "Notifications disabled by the owner"
                      : share.muted
                        ? "Notifications off"
                        : "Notifications on"}
                  </p>
                </div>
                <CycleShareMenu share={share} ownerName={share.owner.name} />
              </li>
            ))}
          </ul>
        </SettingsSection>
      ) : !settings ? (
        <SettingsSection title="Shared with you">
          <p className="rounded-3xl bg-muted p-4 text-sm text-muted-foreground">
            No one has shared a cycle with you yet. When someone does, you can
            manage their period alerts here.
          </p>
        </SettingsSection>
      ) : null}
    </>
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
