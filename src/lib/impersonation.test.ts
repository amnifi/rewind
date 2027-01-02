import assert from "node:assert/strict";
import { test } from "node:test";
import { blockedWhileImpersonating } from "@/lib/impersonation";

test("lasting access can't be set up while impersonating", () => {
  for (const path of [
    "/oauth2/authorize",
    "/oauth2/consent",
    "/oauth2/continue",
    "/api-key/create",
    "/agent/approve-capability",
    "/host/create",
    "/change-email",
    "/change-password",
    "/request-password-reset",
    "/reset-password",
    "/link-social",
    "/organization/invite-member",
  ]) {
    assert.ok(blockedWhileImpersonating(path), path);
  }
});

test("looking around and leaving still work", () => {
  for (const path of [
    "/get-session",
    "/sign-out",
    "/admin/stop-impersonating",
    "/organization/set-active",
    "/organization/list",
    undefined,
  ]) {
    assert.equal(blockedWhileImpersonating(path), false, String(path));
  }
});
