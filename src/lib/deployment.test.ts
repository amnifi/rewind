import assert from "node:assert/strict";
import { test } from "node:test";
import { staleAction } from "./deployment";

function request(version?: string, action = true, method = "POST") {
  const headers = new Headers();
  if (version) headers.set("X-Deployment-Id", version);
  if (action) headers.set("Next-Action", "example");
  return new Request("https://example.org/app", { method, headers });
}

test("only actions from the current production build reach the dispatcher", () => {
  assert.equal(staleAction(request("current"), "current"), false);
  assert.equal(staleAction(request("previous"), "current"), true);
  assert.equal(staleAction(request(), "current"), true);
});

test("development, regular forms and navigations bypass the action check", () => {
  assert.equal(staleAction(request(), "dev"), false);
  assert.equal(staleAction(request(), undefined), false);
  assert.equal(staleAction(request(undefined, false), "current"), false);
  assert.equal(staleAction(request("previous", true, "GET"), "current"), false);
});
