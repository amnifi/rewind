import assert from "node:assert/strict";
import { test } from "node:test";
import { NOTES_ACCOUNT_LINKING, notesOAuthConfig } from "./notes-oauth";

const env = {
  NOTES_URL: "https://notes.example.com",
  NOTES_CLIENT_ID: "rewind",
  NOTES_CLIENT_SECRET: "secret",
};

test("returns null without env", () => {
  assert.equal(notesOAuthConfig({}), null);
  for (const key of Object.keys(env) as (keyof typeof env)[]) {
    assert.equal(notesOAuthConfig({ ...env, [key]: undefined }), null);
    assert.equal(notesOAuthConfig({ ...env, [key]: "" }), null);
  }
});

test("builds discovery url", () => {
  const config = notesOAuthConfig(env);
  assert.equal(config?.providerId, "notes");
  assert.equal(
    config?.discoveryUrl,
    "https://notes.example.com/.well-known/openid-configuration",
  );
  assert.equal(
    notesOAuthConfig({ ...env, NOTES_URL: "https://notes.example.com/" })
      ?.discoveryUrl,
    "https://notes.example.com/.well-known/openid-configuration",
  );
  assert.equal(config?.pkce, true);
  assert.equal(config?.clientId, "rewind");
});

test("asks for rewind:read", () => {
  assert.deepEqual(notesOAuthConfig(env)?.scopes, [
    "openid",
    "profile",
    "email",
    "offline_access",
    "rewind:read",
  ]);
});

test("trusts notes for account linking", () => {
  assert.equal(NOTES_ACCOUNT_LINKING.enabled, true);
  assert.deepEqual(NOTES_ACCOUNT_LINKING.trustedProviders, ["google", "notes"]);
});

test("blocks implicit sign up", () => {
  assert.equal(notesOAuthConfig(env)?.disableImplicitSignUp, true);
});
