import assert from "node:assert/strict";
import { test } from "node:test";
import { Client } from "pg";
import { APP_ROLE, createAppRole } from "@/db/create-app-role";

/** Needs a migrated, throwaway database in `TEST_DATABASE_URL`. */
const superuserUrl = process.env.TEST_DATABASE_URL ?? "";

async function as<T>(password: string, run: (client: Client) => Promise<T>) {
  const url = new URL(superuserUrl);
  url.username = APP_ROLE;
  url.password = password;
  const client = new Client({ connectionString: url.href });
  await client.connect();
  try {
    return await run(client);
  } finally {
    await client.end();
  }
}

async function superuser(sql: string) {
  const client = new Client({ connectionString: superuserUrl });
  await client.connect();
  try {
    await client.query(sql);
  } finally {
    await client.end();
  }
}

test("the app's database role", { skip: !superuserUrl }, async (t) => {
  t.after(() =>
    superuser(
      `DROP TABLE IF EXISTS app_role_probe; DROP OWNED BY ${APP_ROLE}; DROP ROLE ${APP_ROLE}`,
    ),
  );
  await createAppRole(superuserUrl, "first");

  await t.test("reads and writes rows, and nothing more", async () => {
    // A table a later migration adds is covered without another run.
    await superuser("CREATE TABLE app_role_probe (id serial, note text)");
    await as("first", async (client) => {
      await client.query("INSERT INTO app_role_probe (note) VALUES ('a')");
      await client.query("UPDATE app_role_probe SET note = 'b'");
      await client.query("DELETE FROM app_role_probe");
      await client.query('SELECT count(*) FROM "user"');
      for (const refused of [
        "DROP TABLE app_role_probe",
        "CREATE TABLE mine (id int)",
        "CREATE ROLE other",
        "COPY app_role_probe TO PROGRAM 'id'",
      ]) {
        await assert.rejects(
          client.query(refused),
          /permission denied|must be owner/,
          refused,
        );
      }
    });
  });

  await t.test("changes the password when run again", async () => {
    await createAppRole(superuserUrl, "it's a pass'word");
    await assert.rejects(
      as("first", async () => {}),
      /password/,
    );
    await as("it's a pass'word", async () => {});
  });
});
