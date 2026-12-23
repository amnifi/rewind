import assert from "node:assert/strict";
import { test } from "node:test";
import { strToU8, zipSync } from "fflate";
import { readZipEntry, ZipTooLargeError } from "@/lib/zip";

const LIMIT = 1024 * 1024;

test("reads the file asked for", () => {
  const zip = zipSync({ "a.json": strToU8("{}"), "b.md": strToU8("hi") });
  assert.deepEqual(readZipEntry(zip, "a.json", LIMIT), strToU8("{}"));
  assert.equal(readZipEntry(zip, "c.json", LIMIT), null);
});

test("refuses a small .zip that unpacks past the limit", () => {
  const zip = zipSync({ "a.json": new Uint8Array(LIMIT + 1) });
  assert.ok(zip.byteLength < 10_000);
  assert.throws(() => readZipEntry(zip, "a.json", LIMIT), ZipTooLargeError);
});

test("a .zip that lies about the size can't unpack past it", () => {
  const zip = zipSync({ "a.json": new Uint8Array(LIMIT * 4) });
  // The unpacked size sits 24 bytes into the central directory's record.
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  for (let at = 0; at < zip.byteLength - 4; at++) {
    if (view.getUint32(at, true) === 0x02014b50) {
      view.setUint32(at + 24, 100, true);
    }
  }
  let size = 0;
  try {
    size = readZipEntry(zip, "a.json", LIMIT)?.byteLength ?? 0;
  } catch {}
  assert.ok(size <= 100);
});
