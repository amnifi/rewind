import assert from "node:assert/strict";
import { test } from "node:test";
import { bodyTooLarge, storageLimit } from "@/lib/upload-guard";

const MB = 1024 * 1024;

test("the storage limit comes from the setting, and 0 turns it off", () => {
  assert.equal(storageLimit(undefined), 5120 * MB);
  assert.equal(storageLimit("100"), 100 * MB);
  assert.equal(storageLimit("0"), null);
  assert.equal(storageLimit("lots"), 5120 * MB);
});

test("an oversized body is noticed from its length", () => {
  const sized = (length: number) =>
    new Request("http://localhost/", {
      method: "POST",
      headers: { "content-length": String(length) },
    });
  assert.ok(bodyTooLarge(sized(20 * MB), 8 * MB));
  assert.equal(bodyTooLarge(sized(8 * MB + 200), 8 * MB), false);
});
