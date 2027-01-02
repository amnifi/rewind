import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

const ROOT = process.cwd();

// Module boundaries that later tasks enforce. Each entry says which files
// (`from`, matched against the repo-relative path) must not import which
// specifiers (`importing`). Later tasks append entries here.
export const FORBIDDEN: { from: RegExp; importing: RegExp; why: string }[] = [
  {
    from: /^src\//,
    importing:
      /^@\/(components\/(notes|notes-list|docs)\/|lib\/capture-queue$)/,
    why: "notes and docs UI and offline capture are removed in Task 4",
  },
  {
    from: /^src\/(?!components\/reminders\/)/,
    importing: /^@\/components\/reminders\/use-now$/,
    why: "useNow moves to @/hooks/use-now in Task 2",
  },
  {
    from: /^src\/lib\/(category|assistant-category-tools)\.ts$/,
    importing: /^@\/lib\/reminder-avatar$/,
    why: "AVATAR_ICON_NAMES moves to @/lib/category in Task 2",
  },
  {
    from: /^src\/(lib\/reminder[^/]*\.ts|lib\/assistant-reminder-tools\.ts|components\/reminders\/.*)$/,
    importing:
      /^@\/(lib\/(notes(?:-link(?:-server)?|-oauth)?|reminder-links|docs|doc-access)|db\/schema\/(notes|docs))$/,
    why: "reminders are independent of external notes and documents",
  },
  {
    from: /^src\//,
    importing:
      /^@\/lib\/(notes|docs|doc-access|doc-mutations|doc-sharing|links|markdown-syntax|assistant-tools|assistant-edit-tools|assistant-share-tools|ai-edits|export)$|^@\/components\/assistant\/(apply-edit|edit-card|editor-snapshot)$|^@\/app\/app\/v1\/(link-actions|ai-actions)$/,
    why: "notes and docs server code, assistant tools and editor edits are removed in Task 5",
  },
  {
    from: /^src\//,
    importing: /^@tiptap\//,
    why: "the editor is gone; nothing imports @tiptap/* (Task 5)",
  },
  {
    from: /^src\//,
    importing: /^@\/db\/schema\/(notes|docs)$/,
    why: "the notes and docs tables are gone from the schema (Task 6)",
  },
];

async function listSources(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await listSources(full)));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

// A simple regex scan, not a parser. It catches `from "x"` (imports and
// `export … from`), side-effect `import "x"` and `import("x")`. Relative
// paths are not resolved; rules use `@/` paths.
function importsOf(text: string): string[] {
  const specifiers: string[] = [];
  for (const match of text.matchAll(/\bfrom\s+["']([^"']+)["']/g)) {
    specifiers.push(match[1]);
  }
  for (const match of text.matchAll(/\bimport\s+["']([^"']+)["']/g)) {
    specifiers.push(match[1]);
  }
  for (const match of text.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g)) {
    specifiers.push(match[1]);
  }
  return specifiers;
}

test("no forbidden imports", async () => {
  const files = await listSources(path.join(ROOT, "src"));
  const violations: string[] = [];
  for (const file of files) {
    const rel = path.relative(ROOT, file).split(path.sep).join("/");
    const text = await readFile(file, "utf8");
    for (const specifier of importsOf(text)) {
      for (const rule of FORBIDDEN) {
        if (rule.from.test(rel) && rule.importing.test(specifier)) {
          violations.push(`${rel} imports "${specifier}": ${rule.why}`);
        }
      }
    }
  }
  assert.deepEqual(violations, []);
});
