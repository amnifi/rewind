import {
  CircleAlertIcon,
  CircleXIcon,
  ClockIcon,
  ExternalLinkIcon,
  HardDriveIcon,
  LoaderIcon,
  RepeatIcon,
} from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminBackupRuns } from "@/components/admin/backup-runs";
import { IconTile } from "@/components/brand/primitives";
import type { Tone } from "@/components/brand/tone";
import {
  SettingsSection,
  SettingsTitle,
  settingsNoticeClass,
} from "@/components/settings/settings-panels";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  adminBackupCounts,
  adminRecentRuns,
  backupsAvailability,
} from "@/lib/backups";
import { backupQueue, queueConfigured } from "@/lib/queue";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Backups" };

export default function AdminBackupsPage() {
  return (
    <div className="flex w-full min-w-0 flex-col gap-7 sm:gap-8">
      <Suspense fallback={<AdminBackupsSkeleton />}>
        <AdminBackupsGate />
      </Suspense>
    </div>
  );
}

async function AdminBackupsGate() {
  // The layout checks too; this keeps the page's data behind it as well.
  await requireAdmin();
  const unavailable = backupsAvailability();
  return (
    <>
      <SettingsTitle
        title="Backups"
        description="Google Drive backups and restores for everyone on this server."
      />
      {unavailable ? (
        <Alert className={settingsNoticeClass}>
          <CircleAlertIcon />
          <AlertDescription>Backups are off: {unavailable}</AlertDescription>
        </Alert>
      ) : (
        <BackupStats />
      )}
      <SettingsSection
        title="Recent activity"
        description="The latest 50 backups and restores. Bull Board has every job on the queue, with retries and logs."
        action={
          !queueConfigured() ? null : (
            <Button
              variant="outline"
              className="h-10 md:h-9"
              nativeButton={false}
              render={
                <a href="/api/admin/queues" target="_blank" rel="noopener" />
              }
            >
              <ExternalLinkIcon />
              Open Bull Board
            </Button>
          )
        }
      >
        <AdminBackupRuns runs={await adminRecentRuns()} />
      </SettingsSection>
    </>
  );
}

async function BackupStats() {
  const [people, jobs] = await Promise.all([
    adminBackupCounts(),
    backupQueue()
      .getJobCounts("waiting", "active", "delayed", "failed")
      .catch(() => null),
  ]);
  const items: {
    label: string;
    value: number | null;
    icon: typeof HardDriveIcon;
    tone: Tone;
  }[] = [
    {
      label: "Drive connected",
      value: people.connected,
      icon: HardDriveIcon,
      tone: "brand",
    },
    {
      label: "On a schedule",
      value: people.scheduled,
      icon: RepeatIcon,
      tone: "info",
    },
    {
      label: "Running now",
      value: jobs ? (jobs.active ?? 0) : null,
      icon: LoaderIcon,
      tone: "success",
    },
    {
      label: "Waiting",
      value: jobs ? (jobs.waiting ?? 0) + (jobs.delayed ?? 0) : null,
      icon: ClockIcon,
      tone: "muted",
    },
    {
      label: "Failed (kept 30 days)",
      value: jobs ? (jobs.failed ?? 0) : null,
      icon: CircleXIcon,
      tone: "destructive",
    },
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {items.map((item) => (
        <div
          key={item.label}
          className="flex min-w-0 flex-col gap-3 rounded-3xl bg-muted p-4"
        >
          <IconTile
            icon={item.icon}
            tone={item.tone}
            size="xs"
            className="size-7.5 rounded-[0.625rem] [&_svg]:size-4"
          />
          <div className="flex min-w-0 flex-col-reverse">
            <dt className="truncate text-xs font-semibold text-muted-foreground">
              {item.label}
            </dt>
            <dd className="num text-2xl font-extrabold tracking-tight">
              {item.value === null ? "–" : item.value.toLocaleString("en")}
            </dd>
          </div>
        </div>
      ))}
    </dl>
  );
}

function AdminBackupsSkeleton() {
  return (
    <div className="flex flex-col gap-7 sm:gap-8">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-9 w-36 sm:h-10" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {["a", "b", "c", "d", "e"].map((key) => (
          <Skeleton key={key} className="h-28 rounded-3xl" />
        ))}
      </div>
      <Skeleton className="h-24 w-full rounded-3xl" />
      <Skeleton className="h-80 w-full rounded-3xl" />
    </div>
  );
}
