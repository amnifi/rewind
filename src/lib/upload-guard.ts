import { storedBytes } from "@/lib/storage";
import { overUsageLimit } from "@/lib/usage-limit";

/** Room for the multipart wrapping around the file itself. */
const FORM_OVERHEAD = 64 * 1024;
const DEFAULT_LIMIT_MB = 5120;

/** `STORAGE_USER_LIMIT_MB` in bytes; null when it's 0, for no limit. */
export function storageLimit(value: string | undefined): number | null {
  const mb = value?.trim() ? Number(value) : DEFAULT_LIMIT_MB;
  if (!Number.isFinite(mb) || mb < 0) return DEFAULT_LIMIT_MB * 1024 * 1024;
  return mb === 0 ? null : mb * 1024 * 1024;
}

/**
 * Server-only: whether a request is plainly larger than `max`, before its
 * body is read into memory.
 */
export function bodyTooLarge(request: Request, max: number) {
  return Number(request.headers.get("content-length")) > max + FORM_OVERHEAD;
}

/** Why this person can't store another `size` bytes right now, or null. */
export async function uploadRefused(
  userId: string,
  size: number,
): Promise<{ message: string; status: number } | null> {
  const over = await overUsageLimit(userId, "upload");
  if (over) return { message: over, status: 429 };
  const limit = storageLimit(process.env.STORAGE_USER_LIMIT_MB);
  if (limit === null) return null;
  let used: number;
  try {
    used = await storedBytes([`images/${userId}/`, `files/${userId}/`]);
  } catch (error) {
    // Some storage keys may only read and write; uploads still work there.
    console.warn("[uploads] couldn't measure storage use", error);
    return null;
  }
  if (used + size <= limit) return null;
  return {
    message: "Your storage is full, so this can't be uploaded.",
    status: 413,
  };
}
