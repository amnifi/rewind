import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import { getTableColumns } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import {
  account,
  category,
  invitation,
  itemCategory,
  member,
  organization,
  reminder,
  reminderOccurrence,
  reminderSettings,
  user,
  userAiSettings,
} from "../db/schema";
import { notesFixture } from "./fixture";
import { mapImport, type RewindRows } from "./map";

// Every key a mapped row carries must be a column of the Rewind table; a
// Notes column Rewind lacks would otherwise be silently dropped by drizzle.
const tables: [keyof RewindRows, PgTable][] = [
  ["users", user],
  ["accounts", account],
  ["organizations", organization],
  ["members", member],
  ["invitations", invitation],
  ["categories", category],
  ["itemCategories", itemCategory],
  ["reminders", reminder],
  ["occurrences", reminderOccurrence],
  ["reminderSettings", reminderSettings],
  ["userAiSettings", userAiSettings],
];

test("mapped rows only carry Rewind column names", () => {
  const keys = { notes: randomBytes(32), rewind: randomBytes(32) };
  const mapped = mapImport(notesFixture(keys.notes), keys);
  for (const [name, table] of tables) {
    const rows = mapped[name] as Record<string, unknown>[];
    assert.ok(rows.length > 0, `fixture has a ${name} row`);
    const columns = Object.keys(getTableColumns(table));
    for (const row of rows) {
      for (const key of Object.keys(row)) {
        assert.ok(
          columns.includes(key),
          `${name}: "${key}" is not a Rewind column`,
        );
      }
    }
  }
});
