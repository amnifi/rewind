import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import {
  decryptStringWith,
  encryptStringWith,
  SecretboxDecryptError,
} from "../lib/secretbox";
import { avatarKey, mapImport, type NotesRows } from "./map";

const keys = { notes: randomBytes(32), rewind: randomBytes(32) };

function rows(over: Partial<NotesRows> = {}): NotesRows {
  return {
    users: [],
    accounts: [],
    organizations: [],
    members: [],
    invitations: [],
    categories: [],
    itemCategories: [],
    reminders: [],
    occurrences: [],
    reminderSettings: [],
    aiSettings: [],
    appSettings: null,
    noteTitles: new Map(),
    docTitles: new Map(),
    ...over,
  };
}

test("accounts drop tokens, keep password", () => {
  const out = mapImport(
    rows({
      accounts: [
        {
          id: "a1",
          account_id: "x",
          provider_id: "credential",
          user_id: "u1",
          password: "hash",
          access_token: "a",
          refresh_token: "r",
          id_token: "i",
          access_token_expires_at: new Date(),
          refresh_token_expires_at: new Date(),
        },
      ],
    }),
    keys,
  );
  const a = out.accounts[0];
  assert.equal(a.password, "hash");
  assert.equal(a.accountId, "x");
  assert.equal(a.providerId, "credential");
  assert.equal(a.userId, "u1");
  assert.equal(a.accessToken, null);
  assert.equal(a.refreshToken, null);
  assert.equal(a.idToken, null);
  assert.equal(a.accessTokenExpiresAt, null);
  assert.equal(a.refreshTokenExpiresAt, null);
});

test("only pending invitations move", () => {
  const inv = (id: string, status: string) => ({
    id,
    organization_id: "o1",
    email: "e@x.io",
    status,
    inviter_id: "u1",
    expires_at: new Date(),
  });
  const out = mapImport(
    rows({
      invitations: [
        inv("i1", "pending"),
        inv("i2", "accepted"),
        inv("i3", "canceled"),
      ],
    }),
    keys,
  );
  assert.deepEqual(
    out.invitations.map((i) => i.id),
    ["i1"],
  );
  assert.equal(out.invitations[0].organizationId, "o1");
  assert.equal(out.invitations[0].inviterId, "u1");
});

test("categories move only when a reminder uses them", () => {
  const out = mapImport(
    rows({
      categories: [
        { id: "c1", user_id: "u1", name: "One" },
        { id: "c2", user_id: "u1", name: "Two" },
      ],
      itemCategories: [
        {
          id: "ic1",
          user_id: "u1",
          category_id: "c1",
          reminder_id: "r1",
          note_id: null,
          doc_id: null,
        },
        {
          id: "ic2",
          user_id: "u1",
          category_id: "c2",
          reminder_id: null,
          note_id: "n1",
          doc_id: null,
        },
      ],
    }),
    keys,
  );
  assert.deepEqual(
    out.categories.map((c) => c.id),
    ["c1"],
  );
  assert.equal(out.itemCategories.length, 1);
  const ic = out.itemCategories[0];
  assert.equal(ic.reminderId, "r1");
  assert.equal(ic.categoryId, "c1");
  assert.equal("noteId" in ic, false);
  assert.equal("docId" in ic, false);
});

test("reminder keeps ids and takes cached titles", () => {
  const out = mapImport(
    rows({
      reminders: [
        { id: "r1", user_id: "u1", title: "T", note_id: "n1", doc_id: "d9" },
      ],
      noteTitles: new Map([["n1", "Groceries"]]),
    }),
    keys,
  );
  const r = out.reminders[0];
  assert.equal(r.noteId, "n1");
  assert.equal(r.noteTitle, "Groceries");
  assert.equal(r.docId, "d9");
  assert.equal(r.docTitle, null);
});

test("user time zone is the newest reminder's zone", () => {
  const rem = (id: string, user: string, at: string, tz: string | null) => ({
    id,
    user_id: user,
    title: id,
    created_at: new Date(at),
    time_zone: tz,
  });
  const out = mapImport(
    rows({
      users: [
        { id: "u1", name: "A", email: "a@x.io" },
        { id: "u2", name: "B", email: "b@x.io" },
      ],
      reminders: [
        rem("r1", "u1", "2026-01-01", "Asia/Kolkata"),
        rem("r3", "u1", "2026-04-01", null),
        rem("r2", "u1", "2026-03-01", "Europe/Paris"),
      ],
    }),
    keys,
  );
  assert.equal(out.users.find((u) => u.id === "u1")?.timeZone, "Europe/Paris");
  assert.equal(out.users.find((u) => u.id === "u2")?.timeZone, null);
});

test("ai settings resealed and edit_mode dropped", () => {
  const sealed = encryptStringWith(keys.notes, "sk-secret");
  const out = mapImport(
    rows({
      aiSettings: [
        {
          user_id: "u1",
          settings: { providers: [{ apiKeyEncrypted: sealed }] },
          edit_mode: "x",
        },
      ],
      appSettings: {
        aiSettings: { providers: [{ apiKeyEncrypted: sealed }] },
        aiShared: true,
      },
    }),
    keys,
  );
  const row = out.userAiSettings[0];
  assert.equal("editMode" in row, false);
  const settings = row.settings as { providers: { apiKeyEncrypted: string }[] };
  assert.equal(
    decryptStringWith(keys.rewind, settings.providers[0].apiKeyEncrypted),
    "sk-secret",
  );
  const app = out.appSettings?.aiSettings as typeof settings;
  assert.equal(
    decryptStringWith(keys.rewind, app.providers[0].apiKeyEncrypted),
    "sk-secret",
  );
  assert.equal(out.appSettings?.aiShared, true);
});

test("a sealed value that does not open names its source", () => {
  const bad = { notes: randomBytes(32), rewind: keys.rewind };
  const sealed = encryptStringWith(keys.notes, "k");
  assert.throws(
    () =>
      mapImport(
        rows({
          aiSettings: [{ user_id: "u7", settings: { kEncrypted: sealed } }],
        }),
        bad,
      ),
    (e) =>
      e instanceof SecretboxDecryptError &&
      /user_ai_settings user u7/.test(e.message) &&
      /check NOTES_SECRETS_ENCRYPTION_KEY/.test(e.message),
  );
});

test("avatarKey", () => {
  assert.equal(avatarKey("/api/files/avatars/u1/a.png"), "avatars/u1/a.png");
  assert.equal(avatarKey("https://lh3.googleusercontent.com/x"), null);
  assert.equal(avatarKey(null), null);
});
