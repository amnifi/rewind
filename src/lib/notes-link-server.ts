import { and, desc, eq, isNotNull, or } from "drizzle-orm";
import { after } from "next/server";
import { db } from "@/db";
import { account, reminder } from "@/db/schema";
import { auth } from "@/lib/auth";
import {
  type LinkChange,
  type LinkRow,
  refreshLinkedTitles,
  shouldRefresh,
} from "@/lib/notes-link";

/** When each user's last refresh started; throttles to one a minute. */
const lastStart = new Map<string, number>();

/** Most linked reminders asked about in one refresh, newest first. */
const REFRESH_MAX = 100;

/**
 * The user's Notes access token (refreshed when it has expired), or null
 * when Notes isn't connected or the token can't be had.
 */
async function notesToken(userId: string): Promise<string | null> {
  try {
    const [linked] = await db
      .select({ id: account.id })
      .from(account)
      .where(and(eq(account.userId, userId), eq(account.providerId, "notes")))
      .limit(1);
    if (!linked) return null;
    const { accessToken } = await auth.api.getAccessToken({
      body: { accountId: linked.id, userId },
    });
    return accessToken ?? null;
  } catch {
    return null;
  }
}

/**
 * Writes each change only while the link it was computed for is still in
 * place, so a re-link or unlink made during the Notes request isn't undone.
 */
async function saveChanges(userId: string, changes: LinkChange[]) {
  await Promise.all(
    changes.flatMap(({ id, expectedNoteId, expectedDocId, ...set }) => {
      const noteSet: Partial<typeof reminder.$inferInsert> = {};
      const docSet: Partial<typeof reminder.$inferInsert> = {};
      if ("noteId" in set) noteSet.noteId = set.noteId;
      if ("noteTitle" in set) noteSet.noteTitle = set.noteTitle;
      if ("docId" in set) docSet.docId = set.docId;
      if ("docTitle" in set) docSet.docTitle = set.docTitle;
      const writes = [];
      if (expectedNoteId && Object.keys(noteSet).length > 0) {
        writes.push(
          db
            .update(reminder)
            .set(noteSet)
            .where(
              and(
                eq(reminder.id, id),
                eq(reminder.userId, userId),
                eq(reminder.noteId, expectedNoteId),
              ),
            ),
        );
      }
      if (expectedDocId && Object.keys(docSet).length > 0) {
        writes.push(
          db
            .update(reminder)
            .set(docSet)
            .where(
              and(
                eq(reminder.id, id),
                eq(reminder.userId, userId),
                eq(reminder.docId, expectedDocId),
              ),
            ),
        );
      }
      return writes;
    }),
  );
}

/** Refreshes the link titles of the user's linked reminders. Never throws. */
export async function refreshLinkedTitlesFor(
  userId: string,
  rows: LinkRow[],
): Promise<LinkRow[]> {
  return refreshLinkedTitles(userId, rows, {
    getToken: notesToken,
    fetch,
    save: (changes) => saveChanges(userId, changes),
    notesUrl: process.env.NOTES_URL || null,
  });
}

/**
 * Runs the refresh after the response, so a page renders from cached titles
 * and the next visit shows fresh ones. Does nothing without `NOTES_URL`.
 */
export function refreshLinksAfterRender(userId: string) {
  if (!process.env.NOTES_URL) return;
  const now = Date.now();
  if (!shouldRefresh(lastStart.get(userId), now)) return;
  lastStart.set(userId, now);
  try {
    queueRefresh(userId);
  } catch {
    // `after()` outside a request scope must not break the render.
  }
}

function queueRefresh(userId: string) {
  after(async () => {
    try {
      const rows = await db
        .select({
          id: reminder.id,
          noteId: reminder.noteId,
          noteTitle: reminder.noteTitle,
          docId: reminder.docId,
          docTitle: reminder.docTitle,
        })
        .from(reminder)
        .where(
          and(
            eq(reminder.userId, userId),
            or(isNotNull(reminder.noteId), isNotNull(reminder.docId)),
          ),
        )
        .orderBy(desc(reminder.updatedAt))
        .limit(REFRESH_MAX);
      await refreshLinkedTitlesFor(userId, rows);
    } catch {
      // Cached titles stay; a refresh never breaks a page.
    }
  });
}
