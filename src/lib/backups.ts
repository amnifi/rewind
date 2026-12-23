import { and, desc, eq, inArray, isNotNull, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  type BackupFrequency,
  backupRun,
  backupSettings,
  user,
} from "@/db/schema";
import {
  DriveAuthError,
  type DriveBackupFile,
  driveAccessToken,
  driveConfigured,
  getBackupFile,
  listBackupFiles,
  revokeDriveToken,
  trashBackupFile,
} from "@/lib/google-drive";
import {
  BACKUP_JOB,
  type BackupJobData,
  backupQueue,
  queueConfigured,
  RESTORE_JOB,
  type RestoreJobData,
} from "@/lib/queue";
import {
  decryptString,
  encryptString,
  secretboxConfigured,
} from "@/lib/secretbox";

/**
 * Server-only: Google Drive backups for one user, shared by the Settings
 * page, the assistant and MCP tools and the worker, so the rules stay the
 * same everywhere. The work itself runs on the `backup` queue
 * (`src/worker.ts`); these functions only record and enqueue it.
 */

/** How long apart scheduled backups run. */
export const FREQUENCY_MS: Record<Exclude<BackupFrequency, "off">, number> = {
  hourly: 3600_000,
  every_4_hours: 4 * 3600_000,
  every_12_hours: 12 * 3600_000,
  daily: 24 * 3600_000,
  weekly: 7 * 24 * 3600_000,
};

/** Choices for how many backups stay in Drive. */
export const KEEP_OPTIONS = [5, 7, 14, 30, 60] as const;

const schedulerId = (userId: string) => `backup:${userId}`;

/** Whether this server can do backups at all, and what's missing if not. */
export function backupsAvailability() {
  if (!driveConfigured()) {
    return "Google isn't set up on this server (GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET).";
  }
  if (!secretboxConfigured()) {
    return "The server has no SECRETS_ENCRYPTION_KEY to keep the Drive connection with.";
  }
  if (!queueConfigured()) {
    return "The server has no job queue (REDIS_URL).";
  }
  return null;
}

export async function getBackupSettings(userId: string) {
  const [row] = await db
    .select()
    .from(backupSettings)
    .where(eq(backupSettings.userId, userId));
  return row ?? null;
}

export type BackupStatus = {
  connected: boolean;
  googleEmail: string | null;
  frequency: BackupFrequency;
  keep: number;
  /** When the next scheduled backup runs, if one is scheduled. */
  nextRunAt: string | null;
  lastBackupAt: string | null;
  runs: BackupRunView[];
};

export type BackupRunView = {
  id: string;
  kind: "backup" | "restore";
  trigger: "manual" | "scheduled" | "pre_restore";
  status: "queued" | "running" | "done" | "failed";
  fileName: string | null;
  size: number | null;
  error: string | null;
  createdAt: string;
  finishedAt: string | null;
};

function runView(row: typeof backupRun.$inferSelect): BackupRunView {
  return {
    id: row.id,
    kind: row.kind,
    trigger: row.trigger,
    status: row.status,
    fileName: row.fileName,
    size: row.size,
    error: row.error,
    createdAt: row.createdAt.toISOString(),
    finishedAt: row.finishedAt?.toISOString() ?? null,
  };
}

export async function recentRuns(userId: string, limit = 10) {
  const rows = await db
    .select()
    .from(backupRun)
    .where(eq(backupRun.userId, userId))
    .orderBy(desc(backupRun.createdAt))
    .limit(limit);
  return rows.map(runView);
}

export async function backupStatus(userId: string): Promise<BackupStatus> {
  const [settings, runs, [last]] = await Promise.all([
    getBackupSettings(userId),
    recentRuns(userId),
    db
      .select({ finishedAt: backupRun.finishedAt })
      .from(backupRun)
      .where(
        and(
          eq(backupRun.userId, userId),
          eq(backupRun.kind, "backup"),
          eq(backupRun.status, "done"),
        ),
      )
      .orderBy(desc(backupRun.finishedAt))
      .limit(1),
  ]);
  const frequency = settings?.frequency ?? "off";
  let nextRunAt: string | null = null;
  if (settings?.refreshToken && frequency !== "off" && queueConfigured()) {
    const scheduler = await backupQueue()
      .getJobScheduler(schedulerId(userId))
      .catch(() => undefined);
    if (scheduler?.next) nextRunAt = new Date(scheduler.next).toISOString();
  }
  return {
    connected: Boolean(settings?.refreshToken),
    googleEmail: settings?.googleEmail ?? null,
    frequency,
    keep: settings?.keep ?? 14,
    nextRunAt,
    lastBackupAt: last?.finishedAt?.toISOString() ?? null,
    runs,
  };
}

/** Saves the Google account the user just connected. */
export async function saveDriveConnection(
  userId: string,
  refreshToken: string,
  googleEmail: string | null,
) {
  const sealed = encryptString(refreshToken);
  const now = new Date();
  const [previous] = await db
    .select({
      refreshToken: backupSettings.refreshToken,
      googleEmail: backupSettings.googleEmail,
    })
    .from(backupSettings)
    .where(eq(backupSettings.userId, userId));
  await db
    .insert(backupSettings)
    .values({
      userId,
      refreshToken: sealed,
      googleEmail,
      connectedAt: now,
    })
    .onConflictDoUpdate({
      target: backupSettings.userId,
      // A different account has its own Drive: the folder is found again.
      set: {
        refreshToken: sealed,
        googleEmail,
        connectedAt: now,
        folderId: null,
      },
    });
  // Google revokes a whole grant, not one token: revoking the old token of
  // the same account would cut off the one just granted. Only a different
  // account's old grant is revoked.
  const otherAccount =
    previous?.googleEmail &&
    googleEmail &&
    previous.googleEmail !== googleEmail;
  if (previous?.refreshToken && otherAccount) {
    await revokeDriveToken(decryptString(previous.refreshToken)).catch(
      () => {},
    );
  }
  await syncSchedule(userId);
}

/** Forgets the Google account and stops scheduled backups. Files stay in Drive. */
export async function disconnectDrive(userId: string) {
  const settings = await getBackupSettings(userId);
  if (!settings?.refreshToken) return { ok: true as const };
  await db
    .update(backupSettings)
    .set({ refreshToken: null, folderId: null })
    .where(eq(backupSettings.userId, userId));
  await revokeDriveToken(decryptString(settings.refreshToken)).catch(() => {});
  await syncSchedule(userId);
  return { ok: true as const };
}

/** Called when Google refuses the token: the user has to connect again. */
export async function markDriveDisconnected(userId: string) {
  await db
    .update(backupSettings)
    .set({ refreshToken: null })
    .where(eq(backupSettings.userId, userId));
  await syncSchedule(userId);
}

export async function updateBackupSchedule(
  userId: string,
  input: { frequency?: BackupFrequency; keep?: number },
): Promise<{ error: string } | { ok: true }> {
  if (
    input.keep !== undefined &&
    !(KEEP_OPTIONS as readonly number[]).includes(input.keep)
  ) {
    return { error: "Pick how many backups to keep from the list." };
  }
  await db
    .insert(backupSettings)
    .values({ userId, ...input })
    .onConflictDoUpdate({ target: backupSettings.userId, set: input });
  await syncSchedule(userId);
  return { ok: true as const };
}

/**
 * Makes the queue's repeat schedule match the user's settings: one job
 * scheduler per user while Drive is connected and a frequency is set. An
 * unchanged schedule is left alone, so its next run doesn't move.
 */
export async function syncSchedule(userId: string) {
  if (!queueConfigured()) return;
  const settings = await getBackupSettings(userId);
  const queue = backupQueue();
  const id = schedulerId(userId);
  if (!settings?.refreshToken || settings.frequency === "off") {
    await queue.removeJobScheduler(id);
    return;
  }
  const every = FREQUENCY_MS[settings.frequency];
  const current = await queue.getJobScheduler(id).catch(() => undefined);
  if (current && Number(current.every) === every) return;
  await queue.upsertJobScheduler(
    id,
    // The first run is one interval from now, not straight away.
    { every, startDate: Date.now() + every },
    {
      name: BACKUP_JOB,
      data: { userId } satisfies BackupJobData,
    },
  );
}

/** Drops a user's repeat schedule, e.g. when their account is deleted. */
export async function removeBackupSchedule(userId: string) {
  if (!queueConfigured()) return;
  await backupQueue().removeJobScheduler(schedulerId(userId));
}

/** Every user's schedule, for the worker on start (the queue may be new). */
export async function syncAllSchedules() {
  const rows = await db
    .select({ userId: backupSettings.userId })
    .from(backupSettings)
    .where(
      and(
        isNotNull(backupSettings.refreshToken),
        ne(backupSettings.frequency, "off"),
      ),
    );
  for (const row of rows) await syncSchedule(row.userId);
  // Schedules whose user turned them off while the worker was down.
  const wanted = new Set(rows.map((row) => schedulerId(row.userId)));
  const schedulers = await backupQueue().getJobSchedulers(0, -1);
  for (const scheduler of schedulers) {
    if (scheduler.key && !wanted.has(scheduler.key)) {
      await backupQueue().removeJobScheduler(scheduler.key);
    }
  }
}

/** An unfinished run of this kind, so a second click doesn't queue another. */
async function pendingRun(userId: string, kind: "backup" | "restore") {
  const [row] = await db
    .select()
    .from(backupRun)
    .where(
      and(
        eq(backupRun.userId, userId),
        eq(backupRun.kind, kind),
        inArray(backupRun.status, ["queued", "running"]),
      ),
    )
    .limit(1);
  return row ?? null;
}

type Settings = typeof backupSettings.$inferSelect;

async function requireConnected(
  userId: string,
): Promise<{ error: string } | { settings: Settings }> {
  const unavailable = backupsAvailability();
  if (unavailable) return { error: `Backups are off: ${unavailable}` };
  const settings = await getBackupSettings(userId);
  if (!settings?.refreshToken) {
    return {
      error:
        "Google Drive isn't connected. Connect it in Settings > Backup first.",
    };
  }
  return { settings };
}

/** Queues a backup now; returns the run (an unfinished one if there is). */
export async function requestBackup(
  userId: string,
): Promise<{ error: string } | { run: BackupRunView; alreadyQueued: boolean }> {
  const ready = await requireConnected(userId);
  if ("error" in ready) return ready;
  const pending = await pendingRun(userId, "backup");
  if (pending) return { run: runView(pending), alreadyQueued: true };
  const [run] = await db
    .insert(backupRun)
    .values({ userId, kind: "backup", trigger: "manual" })
    .returning();
  await backupQueue().add(
    BACKUP_JOB,
    { userId, runId: run.id } satisfies BackupJobData,
    { jobId: run.id },
  );
  return { run: runView(run), alreadyQueued: false };
}

/**
 * Queues a restore of one of the user's backups. The worker first takes a
 * fresh backup of how things are now, so a restore can be undone.
 */
export async function requestRestore(
  userId: string,
  fileId: string,
): Promise<{ error: string } | { run: BackupRunView }> {
  const ready = await requireConnected(userId);
  if ("error" in ready) return ready;
  if (await pendingRun(userId, "restore")) {
    return { error: "A restore is already running. Wait for it to finish." };
  }
  const token = await accessTokenFor(
    userId,
    ready.settings.refreshToken as string,
  );
  if ("error" in token) return token;
  const file = await getBackupFile(token.accessToken, userId, fileId);
  if (!file)
    return { error: "That backup isn't in your Google Drive anymore." };
  const [run] = await db
    .insert(backupRun)
    .values({
      userId,
      kind: "restore",
      trigger: "manual",
      fileId: file.id,
      fileName: file.name,
      size: file.size,
    })
    .returning();
  await backupQueue().add(
    RESTORE_JOB,
    { userId, runId: run.id, fileId: file.id } satisfies RestoreJobData,
    // Not retried: a half-understood failure shouldn't restore twice.
    { jobId: run.id, attempts: 1 },
  );
  return { run: runView(run) };
}

/** A short-lived Drive token, or an error once Google has revoked access. */
export async function accessTokenFor(
  userId: string,
  sealed: string,
): Promise<{ error: string } | { accessToken: string }> {
  try {
    return { accessToken: await driveAccessToken(decryptString(sealed)) };
  } catch (error) {
    if (error instanceof DriveAuthError) {
      await markDriveDisconnected(userId);
      return { error: error.message };
    }
    throw error;
  }
}

/** The user's backups in Drive, newest first. */
export async function listDriveBackups(
  userId: string,
): Promise<{ error: string } | { files: DriveBackupFile[] }> {
  const ready = await requireConnected(userId);
  if ("error" in ready) return ready;
  const token = await accessTokenFor(
    userId,
    ready.settings.refreshToken as string,
  );
  if ("error" in token) return token;
  try {
    return { files: await listBackupFiles(token.accessToken, userId) };
  } catch (error) {
    if (error instanceof DriveAuthError) {
      await markDriveDisconnected(userId);
      return { error: error.message };
    }
    throw error;
  }
}

/** Most backups one call deletes. */
export const DELETE_MAX = 50;

/**
 * Moves some of the user's backups to their Drive trash (Google keeps them
 * 30 days). Each id is checked to be one of their backups; one that fails
 * doesn't stop the rest.
 */
export async function deleteDriveBackups(
  userId: string,
  fileIds: string[],
): Promise<
  | { error: string }
  | {
      items: { id: string; title: string }[];
      failed: { id: string; error: string }[];
    }
> {
  if (!fileIds.length) return { error: "Pick at least one backup." };
  if (fileIds.length > DELETE_MAX) {
    return { error: `Delete up to ${DELETE_MAX} backups at a time.` };
  }
  const ready = await requireConnected(userId);
  if ("error" in ready) return ready;
  const token = await accessTokenFor(
    userId,
    ready.settings.refreshToken as string,
  );
  if ("error" in token) return token;
  const items: { id: string; title: string }[] = [];
  const failed: { id: string; error: string }[] = [];
  for (const fileId of new Set(fileIds)) {
    try {
      const file = await getBackupFile(token.accessToken, userId, fileId);
      if (!file) {
        failed.push({ id: fileId, error: "No backup with that id in Drive." });
        continue;
      }
      await trashBackupFile(token.accessToken, file.id);
      items.push({ id: file.id, title: file.name });
    } catch (error) {
      if (error instanceof DriveAuthError) {
        await markDriveDisconnected(userId);
        return { error: error.message };
      }
      failed.push({
        id: fileId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return { items, failed };
}

export type AdminBackupRun = BackupRunView & {
  userName: string;
  userEmail: string;
};

/** The latest runs across everyone, for the admin page. */
export async function adminRecentRuns(limit = 50): Promise<AdminBackupRun[]> {
  const rows = await db
    .select({ run: backupRun, userName: user.name, userEmail: user.email })
    .from(backupRun)
    .innerJoin(user, eq(user.id, backupRun.userId))
    .orderBy(desc(backupRun.createdAt))
    .limit(limit);
  return rows.map((row) => ({
    ...runView(row.run),
    userName: row.userName,
    userEmail: row.userEmail,
  }));
}

/** Counts for the admin page: people with Drive connected and on a schedule. */
export async function adminBackupCounts() {
  const rows = await db
    .select({
      frequency: backupSettings.frequency,
      connected: sql<boolean>`${backupSettings.refreshToken} is not null`,
    })
    .from(backupSettings);
  const connected = rows.filter((row) => row.connected);
  return {
    connected: connected.length,
    scheduled: connected.filter((row) => row.frequency !== "off").length,
  };
}
