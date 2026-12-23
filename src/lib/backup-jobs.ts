import { type Job, UnrecoverableError } from "bullmq";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { backupRun, backupSettings } from "@/db/schema";
import {
  buildBackupArchive,
  readBackupArchive,
  restoreBackup,
} from "@/lib/backup-data";
import { getBackupSettings, markDriveDisconnected } from "@/lib/backups";
import {
  DriveAuthError,
  deleteBackupFile,
  downloadBackup,
  driveAccessToken,
  ensureBackupFolder,
  listBackupFiles,
  uploadBackup,
} from "@/lib/google-drive";
import type { BackupJobData, RestoreJobData } from "@/lib/queue";
import { decryptString } from "@/lib/secretbox";

/**
 * The backup queue's work, run by `src/worker.ts`. Each job keeps its
 * `backup_run` row up to date, which is what Settings and Admin show; Bull
 * Board shows the job itself.
 */

/** Thrown for failures a retry can't fix, so BullMQ stops retrying. */
class FinalError extends UnrecoverableError {}

async function connectedToken(userId: string) {
  const settings = await getBackupSettings(userId);
  if (!settings?.refreshToken) {
    throw new FinalError("Google Drive isn't connected.");
  }
  try {
    const token = await driveAccessToken(decryptString(settings.refreshToken));
    return { token, settings };
  } catch (error) {
    if (error instanceof DriveAuthError) {
      await markDriveDisconnected(userId);
      throw new FinalError(error.message);
    }
    throw error;
  }
}

async function startRun(
  runId: string | undefined,
  values: Omit<typeof backupRun.$inferInsert, "status">,
) {
  const startedAt = new Date();
  if (runId) {
    await db
      .update(backupRun)
      .set({ status: "running", startedAt, error: null })
      .where(eq(backupRun.id, runId));
    return runId;
  }
  const [run] = await db
    .insert(backupRun)
    .values({ ...values, status: "running", startedAt })
    .returning({ id: backupRun.id });
  return run.id;
}

async function finishRun(
  runId: string,
  values: Partial<typeof backupRun.$inferInsert>,
) {
  await db
    .update(backupRun)
    .set({ ...values, finishedAt: new Date() })
    .where(eq(backupRun.id, runId));
}

/**
 * Builds a backup and uploads it to the user's Drive, then deletes the
 * oldest ones past the user's limit. Returns the new file's id.
 */
async function backUp(userId: string, runId: string) {
  const { token, settings } = await connectedToken(userId);
  const folderId = await ensureBackupFolder(token, settings.folderId);
  if (folderId !== settings.folderId) {
    await db
      .update(backupSettings)
      .set({ folderId })
      .where(eq(backupSettings.userId, userId));
  }
  const archive = await buildBackupArchive(userId);
  const file = await uploadBackup(
    token,
    folderId,
    userId,
    archive.name,
    archive.body,
  );
  await finishRun(runId, {
    status: "done",
    fileId: file.id,
    fileName: file.name,
    size: archive.body.byteLength,
    counts: archive.counts,
  });
  const files = await listBackupFiles(token, userId);
  for (const old of files.slice(settings.keep)) {
    await deleteBackupFile(token, old.id).catch((error) =>
      console.warn(`[backup] couldn't delete old backup ${old.id}`, error),
    );
  }
  return file;
}

function message(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

/** Whether BullMQ will run this job again after this failure. */
function willRetry(job: Job, error: unknown) {
  return (
    !(error instanceof FinalError) &&
    job.attemptsMade + 1 < (job.opts.attempts ?? 1)
  );
}

export async function runBackupJob(job: Job<BackupJobData>) {
  const { userId } = job.data;
  const runId = await startRun(job.data.runId, {
    userId,
    kind: "backup",
    trigger: job.data.runId ? "manual" : "scheduled",
  });
  // A scheduled job's retries reuse the row made on its first attempt.
  if (!job.data.runId) await job.updateData({ ...job.data, runId });
  try {
    const file = await backUp(userId, runId);
    return { runId, fileId: file.id, fileName: file.name };
  } catch (error) {
    await finishRun(runId, {
      status: willRetry(job, error) ? "queued" : "failed",
      error: message(error),
    });
    throw error;
  }
}

export async function runRestoreJob(job: Job<RestoreJobData>) {
  const { userId, runId, fileId } = job.data;
  await startRun(runId, { userId, kind: "restore", trigger: "manual" });
  try {
    const { token } = await connectedToken(userId);
    const data = readBackupArchive(await downloadBackup(token, fileId));

    // How things are right now, so this restore can be undone.
    const [safety] = await db
      .insert(backupRun)
      .values({
        userId,
        kind: "backup",
        trigger: "pre_restore",
        status: "running",
        startedAt: new Date(),
      })
      .returning({ id: backupRun.id });
    try {
      await backUp(userId, safety.id);
    } catch (error) {
      await finishRun(safety.id, { status: "failed", error: message(error) });
      throw new FinalError(
        `Couldn't back up your current revisions first, so nothing was restored: ${message(error)}`,
      );
    }

    const counts = await restoreBackup(userId, data);
    await finishRun(runId, { status: "done", counts });
    return { runId, counts };
  } catch (error) {
    await finishRun(runId, { status: "failed", error: message(error) });
    throw error;
  }
}
