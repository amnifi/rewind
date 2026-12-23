import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import {
  decryptStringWith,
  encryptStringWith,
  SecretboxDecryptError,
} from "../lib/secretbox";
import { resealSecrets } from "./reseal";

test("resealSecrets moves nested *Encrypted fields to the new key", () => {
  const a = randomBytes(32);
  const b = randomBytes(32);
  const v = {
    providers: [
      {
        apiKeyEncrypted: encryptStringWith(a, "k1"),
        apiKeyHint: "…k1",
      },
    ],
    webSearch: {
      tokenEncrypted: encryptStringWith(a, "t"),
      clientSecretEncrypted: null,
    },
  };
  const out = resealSecrets(v, a, b) as typeof v;
  assert.equal(decryptStringWith(b, out.providers[0].apiKeyEncrypted), "k1");
  assert.equal(out.providers[0].apiKeyHint, "…k1");
  assert.equal(decryptStringWith(b, out.webSearch.tokenEncrypted), "t");
  assert.equal(out.webSearch.clientSecretEncrypted, null);
});

test("resealSecrets throws on a value sealed under another key", () => {
  assert.throws(
    () =>
      resealSecrets(
        { apiKeyEncrypted: encryptStringWith(randomBytes(32), "x") },
        randomBytes(32),
        randomBytes(32),
      ),
    SecretboxDecryptError,
  );
});
