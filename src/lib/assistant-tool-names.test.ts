import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CONFIRMED_TOOLS,
  WORKSPACE_WRITE_TOOLS,
} from "@/lib/assistant-tool-names";

test("tool names stay off notes and docs", () => {
  const names = [...WORKSPACE_WRITE_TOOLS, ...CONFIRMED_TOOLS];
  const stray = names.filter((name) =>
    /note|doc|tag|trash|search_workspace/.test(name),
  );
  assert.deepEqual(stray, []);
});

test("only the cycle sharing tools mention sharing, and none grants access", () => {
  const names = [...WORKSPACE_WRITE_TOOLS, ...CONFIRMED_TOOLS];
  const sharing = [...new Set(names)].filter((name) =>
    /share|grant|access/.test(name),
  );
  assert.deepEqual(sharing, ["stop_cycle_shares"]);
});

test("cycle writes are marked as writes, and deleting periods asks first", () => {
  for (const name of [
    "log_period",
    "edit_period",
    "end_period",
    "log_day",
    "update_cycle_settings",
    "delete_periods",
    "stop_cycle_shares",
  ]) {
    assert.ok(WORKSPACE_WRITE_TOOLS.includes(name), name);
  }
  assert.ok((CONFIRMED_TOOLS as readonly string[]).includes("delete_periods"));
  assert.ok(
    (CONFIRMED_TOOLS as readonly string[]).includes("stop_cycle_shares"),
  );
});
