import assert from "node:assert/strict";
import { test } from "node:test";
import { diagramLoadsOutside, isAppFile } from "@/lib/outside-content";

test("only the app's own files count as its own", () => {
  assert.ok(isAppFile("/api/files/images/u1/a.png"));
  for (const src of [
    "https://evil.example/a.png",
    "//evil.example/a.png",
    "/api/files/../auth/sign-out",
    "/api/auth/get-session",
    "data:image/png;base64,AA",
    undefined,
  ]) {
    assert.equal(isAppFile(src), false, String(src));
  }
});

test("diagrams can't bring images, styles or hidden spellings", () => {
  for (const chart of [
    '%%{init: {"themeCSS": "a{background:url(//e)}"}}%%\nflowchart TD',
    "---\nconfig:\n  themeCSS: x\n---\nflowchart TD",
    'flowchart TD\n A@{ "\\x69mg": "https://evil.example" }',
    "flowchart TD\n style A fill:url(https://evil.example)",
    'flowchart TD\n A["<img src=x>"]',
  ]) {
    assert.ok(diagramLoadsOutside(chart), chart);
  }
});
