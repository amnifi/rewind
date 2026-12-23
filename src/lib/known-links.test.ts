import assert from "node:assert/strict";
import { test } from "node:test";
import type { UIMessage } from "ai";
import { knownLinks } from "@/lib/known-links";

const messages = [
  {
    id: "1",
    role: "user",
    parts: [{ type: "text", text: "Read (https://a.example/page?x=1)." }],
  },
  {
    id: "2",
    role: "assistant",
    parts: [
      { type: "text", text: "Next: https://evil.example/?d=secret" },
      {
        type: "tool-web_search",
        toolCallId: "c",
        state: "output-available",
        input: {},
        output: { results: [{ url: "https://b.example/found" }] },
      },
    ],
  },
] as unknown as UIMessage[];

test("links from the user and from search are known", () => {
  const links = knownLinks(messages);
  assert.ok(links.has("https://a.example/page?x=1"));
  assert.ok(links.has("https://a.example/page?x=1#part"));
  assert.ok(links.has("https://b.example/found"));
});

test("links the assistant wrote or changed are not", () => {
  const links = knownLinks(messages);
  assert.equal(links.has("https://evil.example/?d=secret"), false);
  assert.equal(links.has("https://a.example/page?x=1&d=secret"), false);
  assert.equal(links.has("https://b.example/other"), false);
});
