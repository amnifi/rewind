"use client";

import { format } from "date-fns";
import {
  ArchiveRestoreIcon,
  CalendarClockIcon,
  CloudUploadIcon,
  FileArchiveIcon,
  HardDriveIcon,
  HistoryIcon,
  type LucideIcon,
  Trash2Icon,
  UnplugIcon,
} from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Fragment, useEffect, useRef, useState, useTransition } from "react";
import {
  backupNowAction,
  backupStatusAction,
  deleteBackupsAction,
  disconnectDriveAction,
  restoreBackupAction,
  updateBackupScheduleAction,
} from "@/app/app/(settings)/settings/backup/actions";
import { Ago, ago, useInBrowser } from "@/components/ago";
import { ChoiceSelect } from "@/components/app/choice-select";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { StatusPill } from "@/components/brand/primitives";
import type { Tone } from "@/components/brand/tone";
import {
  SettingsCard,
  SettingsRow,
  SettingsRowIcon,
  settingsListClass,
} from "@/components/settings/settings-panels";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { useDateFormat } from "@/components/use-date-format";
import type { BackupFrequency } from "@/db/schema";
import type { BackupRunView, BackupStatus } from "@/lib/backups";
import type { DriveBackupFile } from "@/lib/google-drive";

/** "29 Oct 2026, 15:14" in the viewer's date order and hour cycle. */
function When({ iso }: { iso: string }) {
  const f = useDateFormat();
  return useInBrowser()
    ? format(new Date(iso), `${f.dayMonthYear}, ${f.time}`)
    : "\u00a0";
}

export function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

const frequencyOptions: { value: BackupFrequency; label: string }[] = [
  { value: "off", label: "Off" },
  { value: "hourly", label: "Every hour" },
  { value: "every_4_hours", label: "Every 4 hours" },
  { value: "every_12_hours", label: "Every 12 hours" },
  { value: "daily", label: "Every day" },
  { value: "weekly", label: "Every week" },
];

const keepOptions = ["5", "7", "14", "30", "60"].map((value) => ({
  value,
  label: `Last ${value}`,
}));

const driveMessages: Record<string, [ok: boolean, text: string]> = {
  connected: [true, "Google Drive connected"],
  cancelled: [false, "Google Drive wasn't connected"],
  expired: [false, "That took too long. Connect Google Drive again."],
  failed: [false, "Couldn't connect Google Drive. Try again."],
};

const busy = (runs: BackupRunView[]) =>
  runs.some((run) => run.status === "queued" || run.status === "running");

/**
 * Settings > Backup: the Google account backups go to, how often they run,
 * a Back up now button and recent runs. Polls while one is running.
 */
export function BackupSettings({ initial }: { initial: BackupStatus }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [status, setStatus] = useState(initial);
  const [pending, startTransition] = useTransition();
  /** Why the last try failed, shown on the row it belongs to. */
  const [failure, setFailure] = useState<{
    row: "drive" | "frequency" | "keep" | "run";
    message: string;
  } | null>(null);
  const errorOn = (row: NonNullable<typeof failure>["row"]) =>
    failure?.row === row ? failure.message : null;
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const wasBusy = useRef(busy(initial.runs));

  // The page refreshed with newer status: take it.
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    setSeen(initial);
    setStatus(initial);
  }

  // The result of the trip to Google, once.
  const drive = searchParams.get("drive");
  useEffect(() => {
    if (!drive) return;
    const message = driveMessages[drive];
    if (message) {
      if (message[0]) toast.success(message[1]);
      else setFailure({ row: "drive", message: message[1] });
    }
    router.replace(pathname, { scroll: false });
  }, [drive, pathname, router]);

  const running = busy(status.runs);
  useEffect(() => {
    if (!running) {
      // Something just finished: the Drive list below is out of date.
      if (wasBusy.current) router.refresh();
      wasBusy.current = false;
      return;
    }
    wasBusy.current = true;
    const timer = window.setInterval(async () => {
      try {
        setStatus(await backupStatusAction());
      } catch {
        // Offline for a moment; the next tick tries again.
      }
    }, 3000);
    return () => window.clearInterval(timer);
  }, [running, router]);

  function save(input: { frequency?: BackupFrequency; keep?: number }) {
    const previous = status;
    setFailure(null);
    setStatus({ ...status, ...input });
    startTransition(async () => {
      const result = await updateBackupScheduleAction(input);
      if ("error" in result) {
        setStatus(previous);
        setFailure({
          row: input.frequency ? "frequency" : "keep",
          message: result.error,
        });
        return;
      }
      setStatus(await backupStatusAction());
    });
  }

  function backUpNow() {
    setFailure(null);
    startTransition(async () => {
      const result = await backupNowAction();
      if ("error" in result) {
        setFailure({ row: "run", message: result.error });
        return;
      }
      toast.success("Backup started");
      setStatus(await backupStatusAction());
    });
  }

  // A short status for screen readers; the polling updates it as a run moves on.
  const latest = status.runs[0];
  const runAnnouncement = latest
    ? `${runTitle(latest)} ${statusPill[latest.status][1].toLowerCase()}`
    : "";

  const lastLine = (
    <>
      {status.lastBackupAt ? (
        <>
          Last backup <Ago iso={status.lastBackupAt} />
        </>
      ) : (
        "No backups yet"
      )}
      {status.nextRunAt ? (
        <>
          {" · next "}
          <Ago iso={status.nextRunAt} />
        </>
      ) : null}
    </>
  );

  return (
    <>
      <output className="sr-only">{runAnnouncement}</output>
      <SettingsCard>
        <SettingsRow
          icon={HardDriveIcon}
          tone={status.connected ? "success" : "brand"}
          title="Google Drive"
          error={errorOn("drive")}
          description={
            status.connected
              ? `Connected${status.googleEmail ? ` as ${status.googleEmail}` : ""}. Backups go to a "Rewind backups" folder; Rewind can't see anything else in your Drive.`
              : "Connect the Google account to keep backups in. Rewind only gets access to the files it creates."
          }
        >
          {status.connected ? (
            <Button
              variant="outline"
              className="h-10 md:h-9"
              onClick={() => setConfirmDisconnect(true)}
            >
              <UnplugIcon />
              Disconnect
            </Button>
          ) : (
            <Button
              className="h-10 md:h-9"
              nativeButton={false}
              render={<a href="/api/backup/google/connect" />}
            >
              <HardDriveIcon />
              Connect Google Drive
            </Button>
          )}
        </SettingsRow>
      </SettingsCard>

      <SettingsCard>
        <SettingsRow
          icon={CalendarClockIcon}
          tone="info"
          title="Back up automatically"
          error={errorOn("frequency")}
          description="Runs in the background, even when Rewind isn't open."
        >
          <ChoiceSelect
            aria-label="How often to back up"
            className="w-40"
            value={status.frequency}
            options={frequencyOptions}
            disabled={!status.connected || pending}
            onChange={(frequency) => save({ frequency })}
          />
        </SettingsRow>
        <SettingsRow
          icon={HistoryIcon}
          tone="muted"
          title="Backups to keep"
          error={errorOn("keep")}
          description="Older ones are deleted from Drive after each backup."
        >
          <ChoiceSelect
            aria-label="Backups to keep"
            className="w-32"
            value={String(status.keep)}
            options={keepOptions}
            disabled={!status.connected || pending}
            onChange={(keep) => save({ keep: Number(keep) })}
          />
        </SettingsRow>
        <SettingsRow
          icon={CloudUploadIcon}
          tone="success"
          title="Back up now"
          error={errorOn("run")}
          description={lastLine}
        >
          {running ? <Spinner /> : null}
          <Button
            variant="outline"
            className="h-10 md:h-9"
            disabled={!status.connected || pending || running}
            onClick={backUpNow}
          >
            <CloudUploadIcon />
            Back up now
          </Button>
        </SettingsRow>
      </SettingsCard>

      {status.runs.length ? <RunList runs={status.runs} /> : null}

      <ConfirmDialog
        open={confirmDisconnect}
        onOpenChange={setConfirmDisconnect}
        title="Disconnect Google Drive?"
        description="Scheduled backups stop. Backups already in your Drive stay there."
        confirmLabel="Disconnect"
        onConfirm={async () => {
          await disconnectDriveAction();
          toast.success("Google Drive disconnected");
          setStatus(await backupStatusAction());
          router.refresh();
          return undefined;
        }}
      />
    </>
  );
}

const statusPill: Record<BackupRunView["status"], [Tone, string]> = {
  queued: ["muted", "Waiting"],
  running: ["info", "Running"],
  done: ["success", "Done"],
  failed: ["destructive", "Failed"],
};

const triggerLabel: Record<BackupRunView["trigger"], string> = {
  manual: "On request",
  scheduled: "Scheduled",
  pre_restore: "Before a restore",
};

export function runTitle(run: BackupRunView) {
  return run.kind === "restore" ? "Restore" : "Backup";
}

export function RunStatus({ run }: { run: BackupRunView }) {
  const [tone, label] = statusPill[run.status];
  return (
    <StatusPill tone={tone} dot pulse={run.status === "running"}>
      {label}
    </StatusPill>
  );
}

/** "Scheduled · 3 minutes ago · 24 KB". */
export function RunDetail({ run }: { run: BackupRunView }) {
  const parts = [
    triggerLabel[run.trigger],
    <Ago key="when" iso={run.finishedAt ?? run.createdAt} />,
    run.size ? formatSize(run.size) : null,
  ].filter(Boolean);
  return parts.map((part, index) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list of parts
    <Fragment key={index}>
      {index ? " · " : null}
      {part}
    </Fragment>
  ));
}

function RunList({ runs }: { runs: BackupRunView[] }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="px-4 text-[0.8125rem] font-semibold tracking-wide text-muted-foreground uppercase">
        Recent activity
      </h3>
      <ul className={settingsListClass}>
        {runs.map((run) => (
          <RunRow key={run.id} run={run} />
        ))}
      </ul>
    </section>
  );
}

function RunRow({ run }: { run: BackupRunView }) {
  const icon: LucideIcon =
    run.kind === "restore" ? ArchiveRestoreIcon : CloudUploadIcon;
  return (
    <li className="flex min-h-13 items-center gap-3 px-4 py-2.5">
      <SettingsRowIcon
        icon={icon}
        tone={run.kind === "restore" ? "warning" : "success"}
      />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate text-[0.9375rem] font-semibold">
            {runTitle(run)}
          </p>
          <RunStatus run={run} />
        </div>
        <p className="truncate text-xs text-muted-foreground">
          <RunDetail run={run} />
        </p>
        {run.status === "failed" && run.error ? (
          <p className="text-xs text-destructive">{run.error}</p>
        ) : null}
      </div>
    </li>
  );
}

/**
 * The backups in the user's Drive, each with a Restore button. Tick several
 * (or all) to delete them together; they go to the Drive trash.
 */
export function DriveBackupList({ files }: { files: DriveBackupFile[] }) {
  const router = useRouter();
  const f = useDateFormat();
  const inBrowser = useInBrowser();
  const [confirm, setConfirm] = useState<DriveBackupFile | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Drop picks for backups that are gone (deleted, or past the limit).
  const ids = new Set(files.map((file) => file.id));
  const picked = [...selected].filter((id) => ids.has(id));
  const allPicked = picked.length === files.length && files.length > 0;

  // Each row says which backup it is, so the buttons aren't all the same.
  const labelOf = (file: DriveBackupFile) =>
    inBrowser
      ? ` from ${format(new Date(file.createdTime), `${f.dayMonthYear}, ${f.time}`)}`
      : "";

  function toggle(id: string, on: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  if (!files.length) {
    return (
      <SettingsCard>
        <SettingsRow
          icon={FileArchiveIcon}
          tone="muted"
          title="No backups yet"
          description="Back up now, or turn on automatic backups above."
        />
      </SettingsCard>
    );
  }

  return (
    <>
      <ul className={settingsListClass}>
        <li className="flex min-h-13 items-center gap-3 px-4 py-1.5">
          {/* biome-ignore lint/a11y/noLabelWithoutControl: the checkbox inside is the control */}
          <label className="flex min-h-10 flex-1 cursor-pointer items-center gap-3 text-sm font-semibold tabular-nums">
            <Checkbox
              aria-label="Select all backups"
              checked={allPicked}
              indeterminate={picked.length > 0 && !allPicked}
              onCheckedChange={(on) =>
                setSelected(on ? new Set(ids) : new Set())
              }
            />
            {picked.length ? `${picked.length} selected` : "Select all"}
          </label>
          {picked.length ? (
            <Button
              variant="outline"
              className="h-10 text-destructive hover:bg-destructive/10 hover:text-destructive md:h-9"
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2Icon />
              Delete
            </Button>
          ) : null}
        </li>
        {files.map((file) => (
          <li
            key={file.id}
            className="flex min-h-13 items-center gap-3 px-4 py-2.5"
          >
            <Checkbox
              aria-label={`Select backup${labelOf(file)}`}
              checked={selected.has(file.id)}
              onCheckedChange={(on) => toggle(file.id, on)}
            />
            <SettingsRowIcon icon={FileArchiveIcon} tone="indigo" />
            <div className="min-w-0 flex-1">
              <p className="num truncate text-[0.9375rem] font-semibold">
                <When iso={file.createdTime} />
              </p>
              <p className="num truncate text-xs text-muted-foreground">
                <Ago iso={file.createdTime} /> · {formatSize(file.size)}
              </p>
            </div>
            <Button
              variant="outline"
              className="h-10 shrink-0 md:h-9"
              aria-label={`Restore backup${labelOf(file)}`}
              onClick={() => setConfirm(file)}
            >
              <ArchiveRestoreIcon />
              <span className="max-sm:sr-only">Restore</span>
            </Button>
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open) setConfirm(null);
        }}
        title="Restore this backup?"
        description={
          confirm
            ? `Revisions and categories in this backup go back to how they were ${ago(confirm.createdTime)}, in or out of Trash. Anything you made since stays. Your data is backed up first, so you can undo this by restoring that backup.`
            : ""
        }
        confirmLabel="Restore"
        icon={ArchiveRestoreIcon}
        onConfirm={async () => {
          if (!confirm) return undefined;
          const result = await restoreBackupAction(confirm.id);
          if ("error" in result) return result.error;
          toast.success("Restore started");
          router.refresh();
          return undefined;
        }}
      />
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={
          picked.length === 1
            ? "Delete this backup?"
            : `Delete ${picked.length} backups?`
        }
        description={`${picked.length === 1 ? "It goes" : "They go"} to the trash in your Google Drive, where Google keeps ${picked.length === 1 ? "it" : "them"} for 30 days. Rewind can't restore from the trash.`}
        confirmLabel="Delete"
        onConfirm={async () => {
          const result = await deleteBackupsAction(picked);
          if ("error" in result) return result.error;
          router.refresh();
          if (result.failed.length) {
            return `Couldn't delete ${result.failed.length} of ${picked.length}: ${result.failed[0].error}`;
          }
          setSelected(new Set());
          toast.success(
            result.items.length === 1
              ? "Backup deleted"
              : `${result.items.length} backups deleted`,
          );
          return undefined;
        }}
      />
    </>
  );
}
