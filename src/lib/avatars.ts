// Shared by the browser and the server; nothing here touches storage.

/** Avatars are served back through the app at this path. */
export const FILES_PATH = "/api/files/";

export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;

/**
 * Identify the image from its leading bytes rather than trusting the
 * browser's MIME type: whatever we store is served from our own origin, so
 * an "image" that is really HTML or SVG must never get through.
 */
export function sniffImage(bytes: Uint8Array) {
  const starts = (...sig: number[]) => sig.every((b, i) => bytes[i] === b);
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) {
    return { type: "image/png", ext: "png" };
  }
  if (starts(0xff, 0xd8, 0xff)) return { type: "image/jpeg", ext: "jpg" };
  if (starts(0x47, 0x49, 0x46, 0x38)) return { type: "image/gif", ext: "gif" };
  if (
    starts(0x52, 0x49, 0x46, 0x46) &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { type: "image/webp", ext: "webp" };
  }
  return null;
}

export function avatarKey(userId: string, ext: string) {
  return `avatars/${userId}/${crypto.randomUUID()}.${ext}`;
}
