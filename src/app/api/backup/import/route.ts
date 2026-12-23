import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import {
  IMPORT_MAX_BYTES,
  readImportFile,
  restoreBackup,
} from "@/lib/backup-data";
import { getCycleHome, requireCycleAccess } from "@/lib/cycle-shares";

export const maxDuration = 120;

function error(message: string, status: number) {
  return NextResponse.json({ message }, { status });
}

/**
 * Imports a Rewind backup (.zip or backup.json) or a Cycle.json picked in
 * Settings › Backup (multipart `file`). Without `confirm=1` it only reads the
 * file and says what's in it; with it, the data goes in as a restore does:
 * nothing is deleted. Cycle data goes into the user's own cycle, or into
 * `owner`'s when that person shares theirs with edit access.
 */
export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return error("Not signed in", 401);

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return error("No file uploaded", 400);
  if (file.size > IMPORT_MAX_BYTES) {
    return error("Files must be 10 MB or smaller.", 413);
  }

  const read = readImportFile(new Uint8Array(await file.arrayBuffer()));
  if ("error" in read) return error(read.error, 422);
  if (form?.get("confirm") !== "1") {
    return NextResponse.json({ preview: read.preview });
  }

  const userId = session.user.id;
  const { periods, days } = read.preview;
  let cycleOwnerId = userId;
  if (periods || days) {
    const owner = form?.get("owner");
    if (typeof owner === "string" && owner && owner !== userId) {
      const access = await requireCycleAccess(userId, owner, "write");
      if ("error" in access) return error(access.error, 403);
      cycleOwnerId = owner;
    } else if (!(await getCycleHome(userId)).ownTracking) {
      // Their own cycle is hidden, so data put there would never show.
      return error("Choose whose cycle to import the cycle data into.", 422);
    }
  }

  try {
    await restoreBackup(userId, read.data, cycleOwnerId);
  } catch (cause) {
    console.error("[backup] import failed", cause);
    return error("Couldn't import that file. Nothing was changed.", 500);
  }
  revalidatePath("/app", "layout");
  return NextResponse.json({ imported: read.preview });
}
