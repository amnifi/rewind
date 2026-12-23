import assert from "node:assert/strict";
import { test } from "node:test";
import { utcTimestamps } from "./source";

test("timestamp without time zone parses as UTC in any process zone", () => {
  const parse = utcTimestamps.getTypeParser(1114, "text") as (
    v: string,
  ) => Date;
  assert.equal(
    parse("2026-01-02 03:04:05.123").toISOString(),
    "2026-01-02T03:04:05.123Z",
  );
});

test("other types keep pg's own parsers", () => {
  const parse = utcTimestamps.getTypeParser(23, "text") as (
    v: string,
  ) => number;
  assert.equal(parse("42"), 42);
});
