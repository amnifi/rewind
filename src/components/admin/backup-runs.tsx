"use client";

import { ArchiveRestoreIcon, CloudUploadIcon } from "lucide-react";
import {
  RunDetail,
  RunStatus,
  runTitle,
} from "@/components/settings/backup-settings";
import {
  SettingsRowIcon,
  settingsListClass,
} from "@/components/settings/settings-panels";
import type { AdminBackupRun } from "@/lib/backups";

/** The latest backups and restores across everyone, newest first. */
export function AdminBackupRuns({ runs }: { runs: AdminBackupRun[] }) {
  if (!runs.length) {
    return (
      <p className="rounded-3xl bg-muted px-4 py-4 text-sm text-muted-foreground">
        No one has backed up yet.
      </p>
    );
  }
  return (
    <ul className={settingsListClass}>
      {runs.map((run) => (
        <li
          key={run.id}
          className="flex min-h-13 items-center gap-3 px-4 py-2.5"
        >
          <SettingsRowIcon
            icon={run.kind === "restore" ? ArchiveRestoreIcon : CloudUploadIcon}
            tone={run.kind === "restore" ? "warning" : "success"}
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="truncate text-[0.9375rem] font-semibold">
                {runTitle(run)} · {run.userName}
              </p>
              <RunStatus run={run} />
            </div>
            <p className="truncate text-xs text-muted-foreground">
              {run.userEmail} · <RunDetail run={run} />
            </p>
            {run.status === "failed" && run.error ? (
              <p className="text-xs break-words text-destructive">
                {run.error}
              </p>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}
