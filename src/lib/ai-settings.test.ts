import assert from "node:assert/strict";
import { test } from "node:test";
import { AI_MODEL_KINDS, parseAiSettings } from "./ai-settings";

test("model kinds are text and vision only", () => {
  assert.deepEqual([...AI_MODEL_KINDS], ["text", "vision"]);
});

test("settings stored by the Notes app parse without the dropped keys", () => {
  const parsed = parseAiSettings({
    models: {
      text: { provider: "anthropic", model: "claude-x" },
      embedding: { provider: "openrouter", model: "embed-1" },
      autocomplete: { provider: "openrouter", model: "small" },
    },
    features: { autocomplete: true },
  });
  assert.deepEqual(parsed.models.text, {
    provider: "anthropic",
    model: "claude-x",
  });
  assert.deepEqual(Object.keys(parsed.models).sort(), ["text", "vision"]);
  assert.equal("features" in parsed, false);
});
