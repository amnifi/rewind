"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { backupFrequencies } from "@/db/schema";
import {
  backupStatus,
  deleteDriveBackups,
  disconnectDrive,
  requestBackup,
  requestRestore,
  updateBackupSchedule,
} from "@/lib/backups";
import { getCurrentSession } from "@/lib/session";

const PAGE = "/app/settings/backup";

const scheduleInput = z.object({
  frequency: z.enum(backupFrequencies).optional(),
  keep: z.number().int().optional(),
});

export async function updateBackupScheduleAction(
  input: z.infer<typeof scheduleInput>,
) {
  const { user } = await getCurrentSession();
  const result = await updateBackupSchedule(
    user.id,
    scheduleInput.parse(input),
  );
  revalidatePath(PAGE);
  return result;
}

type Result = { error: string } | { ok: true };

export async function backupNowAction(): Promise<Result> {
  const { user } = await getCurrentSession();
  const result = await requestBackup(user.id);
  revalidatePath(PAGE);
  return "error" in result ? { error: result.error } : { ok: true as const };
}

export async function restoreBackupAction(fileId: string): Promise<Result> {
  const { user } = await getCurrentSession();
  const result = await requestRestore(user.id, z.string().min(1).parse(fileId));
  revalidatePath(PAGE);
  return "error" in result ? { error: result.error } : { ok: true as const };
}

export async function deleteBackupsAction(fileIds: string[]) {
  const { user } = await getCurrentSession();
  const result = await deleteDriveBackups(
    user.id,
    z.array(z.string().min(1).max(200)).parse(fileIds),
  );
  revalidatePath(PAGE);
  return result;
}

export async function disconnectDriveAction() {
  const { user } = await getCurrentSession();
  const result = await disconnectDrive(user.id);
  revalidatePath(PAGE);
  return result;
}

/** The page's status again, polled while a backup or restore is running. */
export async function backupStatusAction() {
  const { user } = await getCurrentSession();
  return backupStatus(user.id);
}
