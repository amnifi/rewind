import assert from "node:assert/strict";
import { test } from "node:test";
import { describeError } from "./cli-errors";

class DrizzleQueryError extends Error {
  constructor(
    message: string,
    readonly query: string,
    readonly params: unknown[],
    cause?: Error,
  ) {
    super(message, { cause });
    this.name = "DrizzleQueryError";
  }
}

test("a DrizzleQueryError never leaks its params", () => {
  const pg = Object.assign(new Error("duplicate key value"), {
    code: "23505",
    constraint: "user_email_unique",
    table: "user",
  });
  const secrets = ["a@example.com", "$argon2id$hash", "c2VhbGVkLWtleQ=="];
  const error = new DrizzleQueryError(
    `Failed query: insert into "user" params: ${secrets.join(",")}`,
    'insert into "user"',
    secrets,
    pg,
  );
  const text = describeError(error);
  for (const s of secrets) assert.ok(!text.includes(s), s);
  assert.ok(!text.includes("params"));
  assert.match(text, /duplicate key value/);
  assert.match(text, /code=23505/);
  assert.match(text, /constraint=user_email_unique/);
  assert.match(text, /table=user/);
});

test("a DrizzleQueryError without a cause is generic", () => {
  const e = new DrizzleQueryError("Failed query params: s3cret", "q", [
    "s3cret",
  ]);
  assert.ok(!describeError(e).includes("s3cret"));
});

test("a plain Error keeps its message", () => {
  assert.equal(
    describeError(new Error("NOTES_DATABASE_URL is not set")),
    "NOTES_DATABASE_URL is not set",
  );
});

test("a non-Error value is not printed", () => {
  assert.equal(describeError({ password: "hunter2" }), "unexpected error");
});
