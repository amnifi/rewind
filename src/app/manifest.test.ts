import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

type Entry = { url?: string; action?: string };

test("manifest has no notes urls", async () => {
  const manifest = JSON.parse(
    await readFile(path.join(process.cwd(), "src/app/manifest.json"), "utf8"),
  ) as { shortcuts?: Entry[]; share_target?: Entry };
  const entries: Entry[] = [
    ...(manifest.shortcuts ?? []),
    ...(manifest.share_target ? [manifest.share_target] : []),
  ];
  const bad = entries
    .flatMap((e) => [e.url, e.action])
    .filter((v): v is string => typeof v === "string")
    .filter((v) => v.includes("/app/notes") || v.includes("/app/docs"));
  assert.deepEqual(bad, []);
});

test("share target action has no query string", async () => {
  const manifest = JSON.parse(
    await readFile(path.join(process.cwd(), "src/app/manifest.json"), "utf8"),
  ) as { share_target?: Entry };
  // A GET share replaces the action's query with the shared params.
  assert.ok(manifest.share_target?.action);
  assert.equal(manifest.share_target.action.includes("?"), false);
});

test("manifest is named Rewind", async () => {
  const manifest = JSON.parse(
    await readFile(path.join(process.cwd(), "src/app/manifest.json"), "utf8"),
  ) as { name?: string; short_name?: string };
  assert.equal(manifest.name, "Rewind");
  assert.equal(manifest.short_name, "Rewind");
});
