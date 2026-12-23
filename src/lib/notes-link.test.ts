import assert from "node:assert/strict";
import { test } from "node:test";
import {
  type LinkChange,
  type LinkRow,
  notesLinkUrl,
  refreshLinkedTitles,
  shouldRefresh,
} from "./notes-link";

const row = (over: Partial<LinkRow> = {}): LinkRow => ({
  id: "r1",
  noteId: null,
  noteTitle: null,
  docId: null,
  docTitle: null,
  ...over,
});

function setup(
  body: unknown = { notes: [], docs: [] },
  opts: { status?: number; token?: string | null; hang?: boolean } = {},
) {
  const calls: string[] = [];
  const saved: LinkChange[][] = [];
  const deps = {
    notesUrl: "https://notes.test" as string | null,
    getToken: async () => (opts.token === undefined ? "tok" : opts.token),
    fetch: ((url: string, init?: RequestInit) => {
      calls.push(url);
      assert.equal(
        (init?.headers as Record<string, string> | undefined)?.Authorization,
        "Bearer tok",
      );
      if (opts.hang) return new Promise(() => {});
      return Promise.resolve(
        new Response(JSON.stringify(body), { status: opts.status ?? 200 }),
      );
    }) as unknown as typeof fetch,
    save: async (changes: LinkChange[]) => {
      saved.push(changes);
    },
    timeoutMs: 1000,
  };
  return { deps, calls, saved };
}

test("skips fetch without a token", async () => {
  const { deps, calls, saved } = setup({}, { token: null });
  const rows = [row({ noteId: "n1", noteTitle: "A" })];
  assert.deepEqual(await refreshLinkedTitles("u", rows, deps), rows);
  assert.equal(calls.length, 0);
  assert.equal(saved.length, 0);
});

test("skips when notesUrl is null", async () => {
  const { deps, calls } = setup();
  const rows = [row({ noteId: "n1", noteTitle: "A" })];
  const out = await refreshLinkedTitles("u", rows, { ...deps, notesUrl: null });
  assert.deepEqual(out, rows);
  assert.equal(calls.length, 0);
});

test("updates changed titles", async () => {
  const { deps, saved } = setup({
    notes: [{ id: "n1", title: "B", url: "https://notes.test/app/notes/n1" }],
    docs: [],
  });
  const out = await refreshLinkedTitles(
    "u",
    [row({ noteId: "n1", noteTitle: "A" })],
    deps,
  );
  assert.equal(out[0].noteTitle, "B");
  assert.deepEqual(saved, [
    [{ id: "r1", noteTitle: "B", expectedNoteId: "n1" }],
  ]);
});

test("fills a link whose cached title is null", async () => {
  const { deps, saved } = setup({
    notes: [{ id: "n1", title: "B", url: "u" }],
    docs: [],
  });
  const out = await refreshLinkedTitles("u", [row({ noteId: "n1" })], deps);
  assert.equal(out[0].noteTitle, "B");
  assert.equal(saved.length, 1);
});

test("clears links Notes no longer returns", async () => {
  const { deps, saved } = setup({ notes: [], docs: [] });
  const out = await refreshLinkedTitles(
    "u",
    [row({ docId: "d1", docTitle: "Plan" })],
    deps,
  );
  assert.equal(out[0].docId, null);
  assert.equal(out[0].docTitle, null);
  assert.deepEqual(saved, [
    [{ id: "r1", docId: null, docTitle: null, expectedDocId: "d1" }],
  ]);
});

test("does not save when nothing changed", async () => {
  const { deps, saved } = setup({
    notes: [{ id: "n1", title: "A", url: "u" }],
    docs: [],
  });
  await refreshLinkedTitles("u", [row({ noteId: "n1", noteTitle: "A" })], deps);
  assert.equal(saved.length, 0);
});

test("keeps cached titles on timeout", async () => {
  const { deps, saved } = setup({}, { hang: true });
  const rows = [row({ noteId: "n1", noteTitle: "A" })];
  const out = await refreshLinkedTitles("u", rows, { ...deps, timeoutMs: 10 });
  assert.deepEqual(out, rows);
  assert.equal(saved.length, 0);
});

test("keeps cached titles on 5xx", async () => {
  const { deps, saved } = setup({}, { status: 503 });
  const rows = [row({ noteId: "n1", noteTitle: "A" })];
  assert.deepEqual(await refreshLinkedTitles("u", rows, deps), rows);
  assert.equal(saved.length, 0);
});

test("one request per call", async () => {
  const { deps, calls } = setup({ notes: [], docs: [] });
  await refreshLinkedTitles(
    "u",
    [
      row({
        id: "a",
        noteId: "n1",
        noteTitle: "A",
        docId: "d1",
        docTitle: "D",
      }),
      row({ id: "b", noteId: "n1", noteTitle: "A" }),
      row({ id: "c", noteId: "n2", noteTitle: "B" }),
    ],
    deps,
  );
  assert.equal(calls.length, 1);
  const url = new URL(calls[0]);
  assert.equal(url.pathname, "/api/rewind/titles");
  assert.deepEqual(url.searchParams.getAll("note"), ["n1", "n2"]);
  assert.deepEqual(url.searchParams.getAll("doc"), ["d1"]);
});

test("builds Notes links", () => {
  assert.equal(
    notesLinkUrl("https://notes.test/", "note", "n 1"),
    "https://notes.test/app/notes/n%201",
  );
  assert.equal(
    notesLinkUrl("https://notes.test", "doc", "d1"),
    "https://notes.test/app/docs/d1",
  );
  assert.equal(notesLinkUrl(null, "doc", "d1"), null);
});

test("each change carries the observed ids it applies to", async () => {
  const { deps, saved } = setup({
    notes: [{ id: "n2", title: "New", url: "u" }],
    docs: [],
  });
  await refreshLinkedTitles(
    "u",
    [
      row({ id: "r1", noteId: "n2", noteTitle: "Old" }),
      row({ id: "r2", noteId: "n3", noteTitle: "Gone", docId: "d1" }),
    ],
    deps,
  );
  assert.deepEqual(saved, [
    [
      { id: "r1", noteTitle: "New", expectedNoteId: "n2" },
      {
        id: "r2",
        noteId: null,
        noteTitle: null,
        docId: null,
        docTitle: null,
        expectedNoteId: "n3",
        expectedDocId: "d1",
      },
    ],
  ]);
});

test("shouldRefresh throttles to one run a minute", () => {
  assert.equal(shouldRefresh(undefined, 1000), true);
  assert.equal(shouldRefresh(1000, 1000 + 59_999), false);
  assert.equal(shouldRefresh(1000, 1000 + 60_000), true);
  assert.equal(shouldRefresh(1000, 1500, 100), true);
});
