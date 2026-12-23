import assert from "node:assert/strict";
import { test } from "node:test";
import { mailName } from "@/lib/mail-name";

test("ordinary names stay as they are", () => {
  for (const name of ["Design", "Ana Pérez", "R&D (Berlin)", "Acme Inc."]) {
    assert.equal(mailName(name), name);
  }
});

test("a name can't carry a link, another line or a letter's worth of text", () => {
  const name = mailName("You won!\n\nClaim at https://evil.example/x now");
  assert.doesNotMatch(name, /\n|:\/\/|evil\.example/);
  assert.ok(mailName("a".repeat(500)).length <= 61);
});
