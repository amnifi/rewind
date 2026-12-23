import { tool } from "ai";
import { z } from "zod";
import { batchIds } from "@/lib/assistant-batch";
import {
  backupStatus,
  DELETE_MAX,
  deleteDriveBackups,
  listDriveBackups,
  requestBackup,
  requestRestore,
} from "@/lib/backups";

const SETTINGS_URL = "/app/settings/backup";

/**
 * Server-only: the assistant's tools for Google Drive backups, the same calls
 * Settings > Backup makes. delete_backups takes many ids; the others don't
 * batch: a backup always covers the whole account, and only one restore runs
 * at a time. restore_backup and delete_backups are in CONFIRMED_TOOLS, so
 * the user confirms them first.
 *
 * Left out on purpose: connecting Google Drive (an OAuth consent in the
 * browser) and the schedule (a setting).
 */
export function backupTools(userId: string) {
  return {
    backup_status: tool({
      description:
        "Show the user's Google Drive backups: whether Drive is connected (and which account), how often backups run, when the last and next ones are, recent backups and restores, and the backups in Drive.",
      inputSchema: z.object({}),
      execute: async () => {
        const status = await backupStatus(userId);
        const drive = status.connected
          ? await listDriveBackups(userId)
          : { files: [] };
        return {
          connected: status.connected,
          googleAccount: status.googleEmail,
          frequency: status.frequency,
          keep: status.keep,
          lastBackupAt: status.lastBackupAt,
          nextBackupAt: status.nextRunAt,
          recent: status.runs.slice(0, 5).map((run) => ({
            kind: run.kind,
            trigger: run.trigger,
            status: run.status,
            at: run.finishedAt ?? run.createdAt,
            error: run.error,
          })),
          backups:
            "files" in drive
              ? drive.files.slice(0, 10).map((file) => ({
                  id: file.id,
                  name: file.name,
                  createdAt: file.createdTime,
                  size: file.size,
                }))
              : [],
          ...("error" in drive ? { driveError: drive.error } : {}),
          url: SETTINGS_URL,
        };
      },
    }),

    backup_now: tool({
      description:
        "Start a backup of all the user's reminders and categories to their Google Drive. It runs in the background and takes a moment; one already waiting or running is reused.",
      inputSchema: z.object({}),
      execute: async () => {
        const result = await requestBackup(userId);
        if ("error" in result) return { error: result.error };
        return {
          id: result.run.id,
          title: "Backup",
          status: result.run.status,
          alreadyQueued: result.alreadyQueued,
          url: SETTINGS_URL,
        };
      },
    }),

    restore_backup: tool({
      description:
        "Restore one of the user's Google Drive backups (an id from backup_status). Every reminder and category in it goes back to how it was then, in or out of Trash as it was; anything made since stays and nothing is deleted. Their data is backed up first, so it can be undone by restoring that backup. Runs in the background; asks the user to confirm first.",
      inputSchema: z.object({
        fileId: z.string().min(1).max(200),
        title: z
          .string()
          .max(300)
          .describe(
            'When the backup was taken, in plain words (e.g. "29 Oct, 14:30"), shown to the user when confirming.',
          ),
      }),
      execute: async ({ fileId }) => {
        const result = await requestRestore(userId, fileId);
        if ("error" in result) return { error: result.error };
        return {
          id: result.run.id,
          title: result.run.fileName ?? "Backup",
          status: result.run.status,
          url: SETTINGS_URL,
        };
      },
    }),

    delete_backups: tool({
      description:
        "Delete one or more of the user's Google Drive backups (ids from backup_status). They go to the trash in their Drive, where Google keeps them 30 days; Rewind can't restore from there. Asks the user to confirm first.",
      inputSchema: z.object({
        ids: batchIds(z.string().min(1).max(200), DELETE_MAX),
        titles: z
          .array(z.string().max(300))
          .max(DELETE_MAX)
          .describe(
            "When each was taken, in plain words, in the same order as ids, shown to the user when confirming.",
          ),
      }),
      execute: async ({ ids }) => {
        const result = await deleteDriveBackups(userId, ids);
        if ("error" in result) return result;
        if (!result.items.length) {
          return {
            error: result.failed[0]?.error ?? "Nothing was deleted.",
            failed: result.failed,
          };
        }
        return {
          items: result.items.map((item) => ({ ...item, url: SETTINGS_URL })),
          ...(result.failed.length ? { failed: result.failed } : {}),
        };
      },
    }),
  };
}
