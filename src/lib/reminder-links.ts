/**
 * A reminder's links to a Notes note or doc: a plain id plus the title
 * cached when the link was made. The title is display only; it is refreshed
 * from Notes elsewhere.
 */
export type ReminderLinkColumns = {
  noteId: string | null;
  noteTitle: string | null;
  docId: string | null;
  docTitle: string | null;
};

export type ReminderLinks = {
  note: { id: string; title: string } | null;
  doc: { id: string; title: string } | null;
};

export function linksOf(row: ReminderLinkColumns): ReminderLinks {
  return {
    note:
      row.noteId && row.noteTitle !== null
        ? { id: row.noteId, title: row.noteTitle }
        : null,
    doc:
      row.docId && row.docTitle !== null
        ? { id: row.docId, title: row.docTitle }
        : null,
  };
}
