import assert from "node:assert/strict";
import { test } from "node:test";
import { linksOf } from "./reminder-links";

const none = { noteId: null, noteTitle: null, docId: null, docTitle: null };

test("linksOf returns the note with its cached title", () => {
  assert.deepEqual(linksOf({ ...none, noteId: "n1", noteTitle: "A" }).note, {
    id: "n1",
    title: "A",
  });
});

test("linksOf drops a note without a title", () => {
  assert.equal(linksOf({ ...none, noteId: "n1" }).note, null);
});

test("linksOf returns the doc with its cached title", () => {
  assert.deepEqual(linksOf({ ...none, docId: "d1", docTitle: "B" }).doc, {
    id: "d1",
    title: "B",
  });
});

test("linksOf drops a doc without a title", () => {
  assert.equal(linksOf({ ...none, docId: "d1" }).doc, null);
});

test("linksOf can return a note and a doc at once", () => {
  assert.deepEqual(
    linksOf({ noteId: "n1", noteTitle: "A", docId: "d1", docTitle: "B" }),
    { note: { id: "n1", title: "A" }, doc: { id: "d1", title: "B" } },
  );
});
