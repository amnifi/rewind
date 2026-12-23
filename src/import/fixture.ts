import { encryptStringWith } from "../lib/secretbox";
import type { NotesRows } from "./map";

/** A small Notes dataset shared by the import tests (not a test itself). */
export function notesFixture(notesKey: Buffer): NotesRows {
  const at = new Date("2026-01-02T03:04:05Z");
  const sealed = () => ({
    providers: [{ apiKeyEncrypted: encryptStringWith(notesKey, "sk-secret") }],
  });
  return {
    users: [
      {
        id: "u1",
        name: "Ada",
        email: "ada@example.com",
        email_verified: true,
        image: "/api/files/avatars/u1.png",
        created_at: at,
        updated_at: at,
        role: "admin",
        banned: false,
        ban_reason: null,
        ban_expires: null,
      },
      {
        id: "u2",
        name: "Bob",
        email: "bob@example.com",
        email_verified: false,
        image: null,
        created_at: at,
        updated_at: at,
        role: null,
        banned: false,
        ban_reason: null,
        ban_expires: null,
      },
    ],
    accounts: [
      {
        id: "a1",
        account_id: "u1",
        provider_id: "credential",
        user_id: "u1",
        access_token: "secret",
        scope: null,
        password: "hash",
        created_at: at,
        updated_at: at,
      },
    ],
    organizations: [
      {
        id: "o1",
        name: "Team",
        slug: "team",
        logo: null,
        created_at: at,
        metadata: null,
      },
    ],
    members: [
      {
        id: "m1",
        organization_id: "o1",
        user_id: "u1",
        role: "owner",
        created_at: at,
      },
      {
        id: "m2",
        organization_id: "o1",
        user_id: "u2",
        role: "member",
        created_at: at,
      },
    ],
    invitations: [
      {
        id: "i1",
        organization_id: "o1",
        email: "cy@example.com",
        role: "member",
        status: "pending",
        expires_at: at,
        created_at: at,
        inviter_id: "u1",
      },
      {
        id: "i2",
        organization_id: "o1",
        email: "di@example.com",
        role: "member",
        status: "accepted",
        expires_at: at,
        created_at: at,
        inviter_id: "u1",
      },
    ],
    categories: [{ id: "c1", user_id: "u1", name: "Study", created_at: at }],
    itemCategories: [
      {
        id: "ic1",
        user_id: "u1",
        category_id: "c1",
        reminder_id: "r1",
        note_id: null,
        doc_id: null,
        created_at: at,
      },
    ],
    reminders: [
      {
        id: "r1",
        user_id: "u1",
        organization_id: null,
        title: "Revise",
        notes: "",
        note_id: "n1",
        doc_id: null,
        time_zone: "Asia/Kolkata",
        repeat: { every: "day" },
        remind: true,
        position: 0,
        created_at: at,
        updated_at: at,
      },
      {
        id: "r2",
        user_id: "u1",
        organization_id: "o1",
        title: "Team",
        notes: "",
        remind: true,
        position: 1,
        created_at: at,
        updated_at: at,
      },
      {
        id: "r3",
        user_id: "u2",
        organization_id: null,
        title: "Bob's",
        notes: "",
        remind: true,
        position: 0,
        created_at: at,
        updated_at: at,
      },
    ],
    occurrences: [
      {
        id: "ro1",
        reminder_id: "r1",
        user_id: "u1",
        occurs_at: at,
        title: "Moved",
        created_at: at,
        updated_at: at,
      },
    ],
    reminderSettings: [
      {
        user_id: "u1",
        review_days: [1, 3],
        review_from_done: true,
        review_sets: null,
        updated_at: at,
      },
    ],
    aiSettings: [
      { user_id: "u1", settings: sealed(), edit_mode: "ask", updated_at: at },
    ],
    appSettings: { aiSettings: sealed(), aiShared: true },
    noteTitles: new Map([["n1", "A note"]]),
    docTitles: new Map(),
  };
}
