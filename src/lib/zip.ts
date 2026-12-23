import { unzipSync } from "fflate";

export class ZipTooLargeError extends Error {}

/**
 * One file out of a .zip, or null when it isn't in there. A few hundred
 * kilobytes can unpack to gigabytes, so the unpacked size is checked before
 * anything is; fflate never writes past the size the .zip declares.
 */
export function readZipEntry(
  body: Uint8Array,
  name: string,
  maxBytes: number,
): Uint8Array | null {
  let found = false;
  const files = unzipSync(body, {
    filter: (file) => {
      // The same name twice would unpack twice.
      if (file.name !== name || found) return false;
      if (file.originalSize > maxBytes) throw new ZipTooLargeError();
      found = true;
      return true;
    },
  });
  return files[name] ?? null;
}
