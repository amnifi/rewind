import assert from "node:assert/strict";
import { test } from "node:test";
import { nextTimeZone, resolveTimeZone } from "./time-zone";

test("resolveTimeZone keeps a valid zone", () => {
  assert.equal(resolveTimeZone("Asia/Kolkata"), "Asia/Kolkata");
});

test("resolveTimeZone falls back to UTC without a zone", () => {
  assert.equal(resolveTimeZone(null), "UTC");
});

test("resolveTimeZone uses the fallback for an invalid zone", () => {
  assert.equal(resolveTimeZone("Not/AZone", "Europe/Paris"), "Europe/Paris");
});

test("resolveTimeZone ignores an invalid fallback", () => {
  assert.equal(resolveTimeZone(null, "Not/AZone"), "UTC");
});

test("nextTimeZone adopts a valid zone when none is saved", () => {
  assert.equal(nextTimeZone(null, "Asia/Kolkata"), "Asia/Kolkata");
});

test("nextTimeZone follows a different valid zone", () => {
  assert.equal(nextTimeZone("Asia/Kolkata", "Europe/Paris"), "Europe/Paris");
});

test("nextTimeZone writes nothing when the zone is unchanged", () => {
  assert.equal(nextTimeZone("Europe/Paris", "Europe/Paris"), null);
});

test("nextTimeZone ignores an invalid or empty zone", () => {
  assert.equal(nextTimeZone("Europe/Paris", "Not/AZone"), null);
  assert.equal(nextTimeZone("Europe/Paris", ""), null);
});
