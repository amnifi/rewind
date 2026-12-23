import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminStats, AdminStatsSkeleton } from "@/components/admin/admin-stats";
import { InstanceSettings } from "@/components/admin/instance-settings";
import { UsersAdmin } from "@/components/admin/users-admin";
import {
  SettingsSection,
  SettingsTitle,
} from "@/components/settings/settings-panels";
import { Skeleton } from "@/components/ui/skeleton";
import { isSignupEnabled } from "@/lib/app-settings";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Users" };

export default function AdminPage() {
  return (
    <div className="flex w-full min-w-0 flex-col gap-7 sm:gap-8">
      <Suspense fallback={<UsersSkeleton />}>
        <AdminGate />
      </Suspense>
    </div>
  );
}

async function AdminGate() {
  // The layout checks too; this keeps the page's data behind it as well.
  const session = await requireAdmin();
  const signupEnabled = await isSignupEnabled();
  return (
    <>
      <SettingsTitle
        title="Users"
        description="Overview of Rewind accounts. Changes apply immediately."
      />
      <Suspense fallback={<AdminStatsSkeleton />}>
        <AdminStats />
      </Suspense>
      <SettingsSection
        title="Sign-up"
        description="Who can create an account on this server."
      >
        <InstanceSettings signupEnabled={signupEnabled} />
      </SettingsSection>
      <SettingsSection
        title="Users"
        description="Everyone with an account on this server."
      >
        <UsersAdmin currentUserId={session.user.id} />
      </SettingsSection>
    </>
  );
}

function UsersSkeleton() {
  return (
    <div className="flex flex-col gap-7 sm:gap-8">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-9 w-32 sm:h-10" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      <AdminStatsSkeleton />
      <Skeleton className="h-16 w-full rounded-3xl" />
      <div className="flex gap-2">
        <Skeleton className="h-10 flex-1 rounded-xl md:h-9" />
        <Skeleton className="h-10 w-28 rounded-full md:h-9" />
      </div>
      <Skeleton className="h-80 w-full rounded-3xl" />
    </div>
  );
}
