import assert from "node:assert/strict";
import { test } from "node:test";
import { strToU8, zipSync } from "fflate";
import {
  periodsToRestore,
  readBackupArchive,
  readImportFile,
} from "./backup-data";

const base = {
  format: "rewind-backup",
  version: 1,
  reminders: [],
  occurrences: [],
  categories: [],
  itemCategories: [],
};
const archive = (extra: object) =>
  zipSync({ "backup.json": strToU8(JSON.stringify({ ...base, ...extra })) });

test("a backup from before Cycle still reads, with no cycle data", () => {
  const data = readBackupArchive(archive({}));
  assert.equal(data.cyclePeriods, undefined);
  assert.equal(data.cycleDayLogs, undefined);
  assert.equal(data.cycleSettings, undefined);
});

test("cycle periods, day logs and settings read back from a backup", () => {
  const data = readBackupArchive(
    archive({
      cyclePeriods: [
        { id: "p1", startDate: "2025-01-01", endDate: null, notes: "" },
      ],
      cycleDayLogs: [
        {
          date: "2025-01-02",
          flow: "heavy",
          symptoms: ["cramps"],
          mood: "calm",
          notes: "x",
        },
      ],
      cycleSettings: { cycleLength: 30, periodLength: 4, lutealLength: 13 },
    }),
  );
  assert.equal(data.cyclePeriods?.[0].startDate, "2025-01-01");
  assert.equal(data.cycleDayLogs?.[0].flow, "heavy");
  assert.equal(data.cycleSettings?.cycleLength, 30);
});

test("cycle check-in opt-out survives backup and older backups omit the preference", () => {
  const lengths = { cycleLength: 30, periodLength: 4, lutealLength: 13 };
  for (const checkInsEnabled of [false, true, undefined]) {
    const data = readBackupArchive(
      archive({ cycleSettings: { ...lengths, checkInsEnabled } }),
    );
    assert.equal(data.cycleSettings?.moodCheckInsEnabled, checkInsEnabled);
    assert.equal(data.cycleSettings?.periodCheckInsEnabled, checkInsEnabled);
  }
  for (const moodCheckInsEnabled of [true, false]) {
    const cycleSettings = {
      ...lengths,
      moodCheckInsEnabled,
      periodCheckInsEnabled: !moodCheckInsEnabled,
    };
    assert.deepEqual(
      readBackupArchive(archive({ cycleSettings })).cycleSettings,
      cycleSettings,
    );
  }
});

test("an edited backup with bad cycle data is refused", () => {
  const badFlow = {
    date: "2025-01-02",
    flow: "torrent",
    symptoms: [],
    mood: null,
    notes: "",
  };
  assert.throws(() => readBackupArchive(archive({ cycleDayLogs: [badFlow] })));
  assert.throws(() =>
    readBackupArchive(
      archive({
        cyclePeriods: [
          { id: "p", startDate: "2025-02-30", endDate: null, notes: "" },
        ],
      }),
    ),
  );
  assert.throws(() =>
    readBackupArchive(
      archive({
        cycleSettings: { cycleLength: 200, periodLength: 5, lutealLength: 14 },
      }),
    ),
  );
});

test("a restore skips periods that would overlap current ones", () => {
  const existing = [
    { id: "now", startDate: "2025-01-10", endDate: "2025-01-14" },
  ];
  const incoming = [
    { id: "a", startDate: "2025-01-01", endDate: "2025-01-05", notes: "" },
    { id: "b", startDate: "2025-01-12", endDate: "2025-01-16", notes: "" },
    { id: "c", startDate: "2025-01-08", endDate: null, notes: "" },
    { id: "d", startDate: "2025-02-01", endDate: "2025-02-04", notes: "" },
  ];
  const chosen = periodsToRestore(existing, incoming, 5).map((p) => p.id);
  // c is open: it counts as 5 days (01-08..01-12) and clashes with "now"
  assert.deepEqual(chosen, ["a", "d"]);
});

test("a restore may update a period under its own id", () => {
  const existing = [
    { id: "p", startDate: "2025-01-01", endDate: "2025-01-03" },
  ];
  const incoming = [
    { id: "p", startDate: "2025-01-01", endDate: "2025-01-05", notes: "" },
  ];
  assert.equal(periodsToRestore(existing, incoming, 5).length, 1);
});

const json = (value: unknown) => strToU8(JSON.stringify(value));

test("an import reads a backup .zip and its backup.json alike", () => {
  const extra = {
    cyclePeriods: [
      { id: "p1", startDate: "2026-11-02", endDate: null, notes: "" },
    ],
  };
  for (const bytes of [archive(extra), json({ ...base, ...extra })]) {
    const result = readImportFile(bytes);
    assert.ok("preview" in result);
    assert.equal(result.preview.kind, "backup");
    assert.equal(result.preview.periods, 1);
  }
});

test("an import reads a Cycle.json into backup form", () => {
  const result = readImportFile(
    json({
      settings: { cycleLength: 29, periodLength: 5, lutealLength: 14 },
      periods: [
        { start: "2026-10-04", end: "2026-10-08" },
        { start: "2026-11-02" },
      ],
      days: [
        { date: "2026-11-02", flow: "heavy", symptoms: ["cramps", "cramps"] },
        { date: "2026-11-02", flow: "medium" },
      ],
    }),
  );
  assert.ok("data" in result);
  assert.deepEqual(
    { ...result.preview },
    {
      kind: "cycle",
      reminders: 0,
      categories: 0,
      periods: 2,
      days: 1,
      cycleSettings: true,
    },
  );
  assert.equal(result.data.cyclePeriods?.[1].endDate, null);
  // The same day twice keeps the last, so it's upserted once.
  assert.equal(result.data.cycleDayLogs?.[0].flow, "medium");
  assert.deepEqual(result.data.cycleDayLogs?.[0].symptoms, []);
});

test("an import says what's wrong with a file it can't take", () => {
  const error = (bytes: Uint8Array) => {
    const result = readImportFile(bytes);
    assert.ok("error" in result);
    return result.error;
  };
  assert.match(error(strToU8("not json")), /valid JSON/);
  assert.match(error(json({ hello: 1 })), /isn't a Rewind/);
  assert.match(
    error(json({ periods: [{ start: "2026-11-05", end: "2026-11-01" }] })),
    /periods\.0: A period can't end before it starts/,
  );
  assert.match(
    error(json({ periods: [{ start: "2026-02-30" }] })),
    /Not a real day/,
  );
  assert.match(error(json({ periods: [] })), /nothing in that file/);
  assert.match(error(json({ ...base, version: 99 })), /newer version/);
  assert.match(
    error(zipSync({ "other.txt": strToU8("x") })),
    /isn't a Rewind backup/,
  );
});

const reminderRow = (repeat: unknown) => ({
  id: "r1",
  organizationId: null,
  title: "Water the plants",
  notes: "",
  avatar: null,
  avatarColor: null,
  dueAt: "2026-12-16T09:00:00.000Z",
  remindAt: null,
  notifiedAt: null,
  completedAt: null,
  repeat,
  timeZone: "Asia/Kolkata",
  repeatUntil: null,
  repeatCount: null,
  remind: true,
  position: 0,
  createdAt: null,
});

test("legacy backups keep revision notes and discard external links", () => {
  const legacy = {
    format: "notes-backup",
    reminders: [
      {
        ...reminderRow(null),
        notes: "Keep this text",
        noteId: "n1",
        noteTitle: "Old note",
        docId: "d1",
        docTitle: "Old document",
      },
    ],
  };
  const expected = { ...reminderRow(null), notes: "Keep this text" };
  const current = readBackupArchive(archive({ reminders: [expected] }));
  assert.deepEqual(
    readBackupArchive(archive(legacy)).reminders,
    current.reminders,
  );
  const result = readImportFile(json({ ...base, ...legacy }));
  assert.ok("data" in result);
  assert.deepEqual(result.data.reminders, current.reminders);
  assert.equal(result.data.reminders[0].notes, expected.notes);
});

test("an import checks a series' repeat rule the way the app saves one", () => {
  const read = (repeat: unknown) =>
    readImportFile(json({ ...base, reminders: [reminderRow(repeat)] }));

  const ok = read({ kind: "weekdays", days: [5, 1, 1] });
  assert.ok("data" in ok);
  assert.deepEqual(ok.data.reminders[0].repeat, {
    kind: "weekdays",
    days: [1, 5],
  });
  assert.ok("data" in read(null));

  for (const bad of [
    { kind: "weekdays", days: [9] },
    { kind: "interval", every: 0, unit: "day" },
    { kind: "hourly" },
    "every day",
  ]) {
    const result = read(bad);
    assert.ok("error" in result, JSON.stringify(bad));
    assert.match(result.error, /reminders\.0\.repeat/);
  }
  // In a .zip too, since a restore from Drive reads the same way.
  assert.throws(
    () =>
      readBackupArchive(
        archive({ reminders: [reminderRow({ kind: "spaced", days: [] })] }),
      ),
    /reminders\.0\.repeat/,
  );
});
