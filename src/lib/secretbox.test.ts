import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import {
  decryptString,
  decryptStringWith,
  encryptStringWith,
  parseMasterKey,
  SecretboxDecryptError,
} from "./secretbox";

test("decryptStringWith opens what encryptStringWith sealed", () => {
  const k = randomBytes(32);
  assert.equal(decryptStringWith(k, encryptStringWith(k, "sk-1")), "sk-1");
});

test("decryptStringWith rejects another key", () => {
  assert.throws(
    () =>
      decryptStringWith(
        randomBytes(32),
        encryptStringWith(randomBytes(32), "x"),
      ),
    (e) =>
      e instanceof SecretboxDecryptError &&
      /does not authenticate under the given key/.test(e.message) &&
      !e.message.includes("SECRETS_ENCRYPTION_KEY"),
  );
});

test("decryptString names SECRETS_ENCRYPTION_KEY when the env key is wrong", () => {
  const previous = process.env.SECRETS_ENCRYPTION_KEY;
  process.env.SECRETS_ENCRYPTION_KEY = randomBytes(32).toString("base64");
  try {
    assert.throws(
      () => decryptString(encryptStringWith(randomBytes(32), "x")),
      (e) =>
        e instanceof SecretboxDecryptError &&
        e.message.includes("SECRETS_ENCRYPTION_KEY"),
    );
  } finally {
    if (previous === undefined) delete process.env.SECRETS_ENCRYPTION_KEY;
    else process.env.SECRETS_ENCRYPTION_KEY = previous;
  }
});

test("parseMasterKey rejects a 16-byte key", () => {
  assert.throws(() => parseMasterKey(randomBytes(16).toString("base64")));
});

test("parseMasterKey returns the 32 decoded bytes", () => {
  const raw = randomBytes(32);
  assert.deepEqual(parseMasterKey(raw.toString("base64")), raw);
});
