import assert from "node:assert/strict";
import { test } from "node:test";
import { overUsageLimit, USAGE_LIMITS } from "@/lib/usage-limit";

test("refuses past the limit, for that person and that thing only", async () => {
  delete process.env.REDIS_URL;
  for (let i = 0; i < USAGE_LIMITS.invite.max; i++) {
    assert.equal(await overUsageLimit("a", "invite"), null);
  }
  assert.match((await overUsageLimit("a", "invite")) ?? "", /invitations/);
  assert.equal(await overUsageLimit("b", "invite"), null);
  assert.equal(await overUsageLimit("a", "upload"), null);
});
