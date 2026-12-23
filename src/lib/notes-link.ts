/**
 * Keeps the note and doc titles cached on reminders fresh by asking Notes
 * (`GET /api/rewind/titles`) with the user's Notes token. Pure: the token,
 * `fetch` and storage come in as `deps`, so it is tested with fakes.
 */

export type LinkRow = {
  id: string;
  noteId: string | null;
  noteTitle: string | null;
  docId: string | null;
  docTitle: string | null;
};

export type LinkChange = {
  id: string;
  noteId?: string | null;
  noteTitle?: string | null;
  docId?: string | null;
  docTitle?: string | null;
  /** The note link observed when read; the write only applies if it still holds. */
  expectedNoteId?: string;
  /** The doc link observed when read; the write only applies if it still holds. */
  expectedDocId?: string;
};

export type LinkDeps = {
  getToken(userId: string): Promise<string | null>;
  fetch: typeof fetch;
  save(changes: LinkChange[]): Promise<void>;
  notesUrl: string | null;
  /** Gives up and keeps cached titles after this long; default 3000. */
  timeoutMs?: number;
};

/** Whether a refresh may start: none began in the last `minIntervalMs`. */
export function shouldRefresh(
  last: number | undefined,
  now: number,
  minIntervalMs = 60_000,
): boolean {
  return last === undefined || now - last >= minIntervalMs;
}

type Titles = { id: string; title: string }[];

/** Where a note or doc opens in Notes; null when `NOTES_URL` is unset. */
export function notesLinkUrl(
  notesUrl: string | null | undefined,
  kind: "note" | "doc",
  id: string,
): string | null {
  if (!notesUrl) return null;
  return `${notesUrl.replace(/\/+$/, "")}/app/${kind}s/${encodeURIComponent(id)}`;
}

function titlesOf(value: unknown): Titles | null {
  if (!Array.isArray(value)) return null;
  const out: Titles = [];
  for (const item of value) {
    if (
      item &&
      typeof item === "object" &&
      typeof (item as { id?: unknown }).id === "string" &&
      typeof (item as { title?: unknown }).title === "string"
    ) {
      out.push({
        id: (item as { id: string }).id,
        title: (item as { title: string }).title,
      });
    }
  }
  return out;
}

async function request(
  deps: LinkDeps,
  token: string,
  noteIds: string[],
  docIds: string[],
): Promise<{ notes: Titles; docs: Titles } | null> {
  const params = new URLSearchParams();
  for (const id of noteIds) params.append("note", id);
  for (const id of docIds) params.append("doc", id);
  const base = (deps.notesUrl ?? "").replace(/\/+$/, "");
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve(null);
    }, deps.timeoutMs ?? 3000);
  });
  const work = (async () => {
    const response = await deps.fetch(
      `${base}/api/rewind/titles?${params.toString()}`,
      {
        headers: { Authorization: `Bearer ${token}` },
        signal: controller.signal,
      },
    );
    if (!response.ok) return null;
    const body = (await response.json()) as {
      notes?: unknown;
      docs?: unknown;
    };
    const notes = titlesOf(body.notes);
    const docs = titlesOf(body.docs);
    return notes && docs ? { notes, docs } : null;
  })().catch(() => null);
  try {
    return await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Asks Notes for the current titles of every note and doc the rows link to,
 * in one request. Changed titles are saved and returned; links Notes no
 * longer returns (deleted, or not shared with the user) are cleared. With no
 * token, no `notesUrl`, a timeout or any failure, the rows come back as they
 * were. Never throws.
 */
export async function refreshLinkedTitles(
  userId: string,
  rows: LinkRow[],
  deps: LinkDeps,
): Promise<LinkRow[]> {
  const noteIds = [
    ...new Set(rows.flatMap((r) => (r.noteId ? [r.noteId] : []))),
  ];
  const docIds = [...new Set(rows.flatMap((r) => (r.docId ? [r.docId] : [])))];
  if (!deps.notesUrl || (noteIds.length === 0 && docIds.length === 0)) {
    return rows;
  }

  const token = await deps.getToken(userId).catch(() => null);
  if (!token) return rows;

  const found = await request(deps, token, noteIds, docIds);
  if (!found) return rows;
  const notes = new Map(found.notes.map((n) => [n.id, n.title]));
  const docs = new Map(found.docs.map((d) => [d.id, d.title]));

  const changes: LinkChange[] = [];
  const next = rows.map((row) => {
    const change: LinkChange = { id: row.id };
    let changed = false;
    const updated = { ...row };
    if (row.noteId) {
      const title = notes.get(row.noteId);
      if (title !== undefined && title === row.noteTitle) {
        // unchanged
      } else {
        change.expectedNoteId = row.noteId;
        changed = true;
      }
      if (title === undefined) {
        change.noteId = updated.noteId = null;
        change.noteTitle = updated.noteTitle = null;
      } else if (title !== row.noteTitle) {
        change.noteTitle = updated.noteTitle = title;
      }
    }
    if (row.docId) {
      const title = docs.get(row.docId);
      if (title !== undefined && title === row.docTitle) {
        // unchanged
      } else {
        change.expectedDocId = row.docId;
        changed = true;
      }
      if (title === undefined) {
        change.docId = updated.docId = null;
        change.docTitle = updated.docTitle = null;
      } else if (title !== row.docTitle) {
        change.docTitle = updated.docTitle = title;
      }
    }
    if (changed) changes.push(change);
    return updated;
  });

  if (changes.length > 0) await deps.save(changes).catch(() => {});
  return next;
}
