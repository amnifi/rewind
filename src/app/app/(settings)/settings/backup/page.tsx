import { CircleAlertIcon } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import {
  BackupImport,
  type ImportTarget,
} from "@/components/settings/backup-import";
import {
  BackupSettings,
  DriveBackupList,
} from "@/components/settings/backup-settings";
import {
  SettingsSection,
  SettingsTitle,
  settingsNoticeClass,
} from "@/components/settings/settings-panels";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import {
  backupStatus,
  backupsAvailability,
  listDriveBackups,
} from "@/lib/backups";
import { getCycleHome } from "@/lib/cycle-shares";
import { getCurrentSession } from "@/lib/session";

export const metadata: Metadata = { title: "Backup" };

export default function BackupPage() {
  return (
    <div className="flex w-full min-w-0 flex-col gap-7 sm:gap-8">
      <SettingsTitle
        title="Backup"
        description="Copies of your revisions in your own Google Drive."
      />
      <Suspense fallback={<BackupSkeleton />}>
        <BackupContent />
      </Suspense>
      <SettingsSection
        title="Import"
        description="Bring data in from a file on this device."
      >
        <Suspense fallback={<Skeleton className="h-24 w-full rounded-3xl" />}>
          <ImportContent />
        </Suspense>
      </SettingsSection>
    </div>
  );
}

async function BackupContent() {
  const { user } = await getCurrentSession();
  const unavailable = backupsAvailability();
  if (unavailable) {
    return (
      <Alert className={settingsNoticeClass}>
        <CircleAlertIcon />
        <AlertDescription>
          Backups aren't available on this server yet. {unavailable}
        </AlertDescription>
      </Alert>
    );
  }
  const status = await backupStatus(user.id);
  return (
    <>
      <SettingsSection
        title="Google Drive"
        description="Where backups go and how often."
      >
        <BackupSettings initial={status} />
      </SettingsSection>
      {status.connected ? (
        <SettingsSection
          title="Your backups"
          description="Each one is a .zip with everything needed to restore, plus your revisions as a readable file."
        >
          <Suspense fallback={<FilesSkeleton />}>
            <DriveBackups userId={user.id} />
          </Suspense>
        </SettingsSection>
      ) : null}
    </>
  );
}

/** The cycles an import can put cycle data into: theirs, and edit shares. */
async function ImportContent() {
  const { user } = await getCurrentSession();
  const home = await getCycleHome(user.id);
  const targets: ImportTarget[] = [
    ...(home.ownTracking ? [{ ownerId: null, label: "My cycle" }] : []),
    ...home.sharedWithMe
      .filter((share) => share.access === "edit")
      .map((share) => ({
        ownerId: share.owner.id,
        label: `${share.owner.name}'s cycle`,
      })),
  ];
  const fallback = home.defaultOwnerId;
  const initial = targets.some((t) => t.ownerId === fallback)
    ? fallback
    : (targets[0]?.ownerId ?? null);
  return <BackupImport targets={targets} initialOwnerId={initial} />;
}

async function DriveBackups({ userId }: { userId: string }) {
  const result = await listDriveBackups(userId);
  if ("error" in result) {
    return (
      <Alert className={settingsNoticeClass}>
        <CircleAlertIcon />
        <AlertDescription>{result.error}</AlertDescription>
      </Alert>
    );
  }
  return <DriveBackupList files={result.files} />;
}

function FilesSkeleton() {
  return <Skeleton className="h-48 w-full rounded-3xl" />;
}

function BackupSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="mx-4 h-3.5 w-28" />
      <Skeleton className="h-24 w-full rounded-3xl" />
      <Skeleton className="h-56 w-full rounded-3xl" />
      <Skeleton className="mx-4 h-3.5 w-28" />
      <FilesSkeleton />
    </div>
  );
}
