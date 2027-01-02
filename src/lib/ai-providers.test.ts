import assert from "node:assert/strict";
import { test } from "node:test";
import { streamText, type UIMessage } from "ai";
import { languageModel } from "./ai-model";
import { listProviderModels } from "./ai-models";
import {
  type AiModelChoice,
  assistantProviders,
  classifyModels,
  MAX_CUSTOM_PROVIDERS,
  OPENAI_BASE_URL,
  parseAiSettings,
  providerIds,
  resolveAiSettings,
  toAiSettingsView,
} from "./ai-settings";
import { readModelSettings } from "./ai-settings-form";
import { chatChoice, resolveTarget } from "./ai-target";
import { generateText } from "./ai-text";
import { encryptString } from "./secretbox";

const first = "custom-11111111-1111-4111-8111-111111111111";
const second = "custom-22222222-2222-4222-8222-222222222222";

test("OpenAI is pinned and custom connections retain separate keys and model choices", () => {
  const settings = parseAiSettings({
    providers: {
      openai: { baseUrl: "https://other.example", apiKeyEncrypted: "sealed-a" },
      openrouter: { baseUrl: "https://legacy.example/v1" },
      [first]: {
        name: "One",
        baseUrl: "https://one.example/v1/",
        apiKeyEncrypted: "sealed-b",
      },
      [second]: {
        name: "Two",
        baseUrl: "https://two.example/api",
        apiKeyEncrypted: "sealed-c",
      },
    },
    models: {
      text: { provider: first, model: "same" },
      vision: { provider: second, model: "same" },
    },
  });
  assert.deepEqual(parseAiSettings(settings), settings);
  assert.equal(settings.providers.openai.baseUrl, OPENAI_BASE_URL);
  assert.equal(
    settings.providers.openrouter.baseUrl,
    "https://legacy.example/v1",
  );
  assert.equal(
    settings.providers[settings.models.text.provider].baseUrl,
    "https://one.example/v1",
  );
  assert.equal(
    settings.providers[settings.models.vision.provider].apiKeyEncrypted,
    "sealed-c",
  );
  const view = toAiSettingsView(settings);
  assert.equal(view.providers[first].hasApiKey, true);
  assert.equal(view.providers[second].name, "Two");
  assert.doesNotMatch(JSON.stringify(view), /sealed-|apiKeyEncrypted/);
});

test("unknown or invalid connections cannot borrow another provider's credentials", () => {
  const settings = parseAiSettings({
    providers: {
      [first]: { baseUrl: "file:///bad", apiKeyEncrypted: "sealed" },
      custom: { baseUrl: "https://invalid.example" },
    },
    models: {
      text: { provider: first, model: "a" },
      vision: { provider: second, model: "b" },
    },
  });
  assert.equal(providerIds(settings.providers).length, 3);
  assert.equal(settings.models.text.model, null);
  assert.equal(settings.models.vision.model, null);
  const shared = parseAiSettings({
    providers: { openai: { apiKeyEncrypted: "shared" } },
    freeModelsOnly: true,
  });
  assert.equal(resolveAiSettings(settings, shared).freeOnly, true);
  assert.deepEqual(assistantProviders(resolveAiSettings(settings, shared)), []);
  const own = parseAiSettings({
    providers: {
      [first]: { baseUrl: "https://one.example", apiKeyEncrypted: "own" },
    },
  });
  assert.equal(
    resolveAiSettings(own, shared).settings.providers.openai.apiKeyEncrypted,
    null,
  );
});

test("discovery, text and streamed chat use the selected endpoint and bearer key", async (t) => {
  for (const provider of ["openai", first] as const) {
    const direct = provider === "openai";
    const baseUrl = direct ? OPENAI_BASE_URL : "https://one.example/v1";
    const target = {
      provider,
      baseUrl,
      model: "gpt-test",
      apiKey: provider,
      trust: "admin" as const,
    };
    const calls: string[] = [];
    t.mock.method(
      globalThis,
      "fetch",
      async (url: string, init: RequestInit) => {
        calls.push(url);
        assert.equal(
          new Headers(init.headers).get("authorization"),
          `Bearer ${provider}`,
        );
        if (url.endsWith("/models"))
          return Response.json({
            data: [
              { id: "gpt-test" },
              { id: "whisper-1" },
              { id: "vendor-chat" },
            ],
          });
        const body = JSON.parse(String(init.body));
        assert.equal(body.model, target.model);
        if (body.stream) {
          const chunk = {
            id: "test",
            object: "chat.completion.chunk",
            created: 1,
            model: target.model,
            choices: [
              {
                index: 0,
                delta: { role: "assistant", content: "hello" },
                finish_reason: "stop",
              },
            ],
          };
          return new Response(
            `data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`,
            { headers: { "Content-Type": "text/event-stream" } },
          );
        }
        assert.equal(body[direct ? "max_completion_tokens" : "max_tokens"], 42);
        return Response.json({ choices: [{ message: { content: "ok" } }] });
      },
    );
    const models = await listProviderModels(
      provider,
      baseUrl,
      provider,
      "admin",
    );
    assert.deepEqual(
      models.map((m) => m.id),
      direct
        ? ["gpt-test", "vendor-chat"]
        : ["gpt-test", "vendor-chat", "whisper-1"],
    );
    assert.equal(
      await generateText(
        target,
        { system: "test", user: "test" },
        { maxTokens: 42 },
      ),
      "ok",
    );
    const stream = streamText({
      model: languageModel(target),
      prompt: "test",
      maxRetries: 0,
    });
    assert.equal(await stream.text, "hello");
    assert.deepEqual(
      calls,
      ["/models", "/chat/completions", "/chat/completions"].map(
        (path) => baseUrl + path,
      ),
    );
    t.mock.restoreAll();
  }
});

test("images in history select vision, explicit picks win and bad keys stay isolated", async (t) => {
  const previous = process.env.SECRETS_ENCRYPTION_KEY;
  process.env.SECRETS_ENCRYPTION_KEY = Buffer.alloc(32, 3).toString("base64");
  t.after(() => {
    if (previous === undefined) delete process.env.SECRETS_ENCRYPTION_KEY;
    else process.env.SECRETS_ENCRYPTION_KEY = previous;
  });
  const own = parseAiSettings({
    providers: {
      openai: { apiKeyEncrypted: encryptString("text-key") },
      [first]: { baseUrl: "https://first.example", apiKeyEncrypted: "corrupt" },
      [second]: {
        baseUrl: "https://second.example",
        apiKeyEncrypted: encryptString("vision-key"),
      },
    },
    models: {
      text: { provider: "openai", model: "chat" },
      vision: { provider: second, model: "vision" },
    },
  });
  const resolved = resolveAiSettings(own, null);
  const image: UIMessage = {
    id: "1",
    role: "user",
    parts: [{ type: "file", mediaType: "image/png", url: "/files/photo.png" }],
  };
  const text: UIMessage = {
    id: "2",
    role: "user",
    parts: [{ type: "text", text: "Explain" }],
  };
  const choose = (messages: UIMessage[], picked?: AiModelChoice) =>
    resolveTarget(resolved, chatChoice(resolved, messages, picked));
  assert.equal((await choose([text]))?.apiKey, "text-key");
  assert.equal((await choose([image]))?.apiKey, "vision-key");
  assert.equal((await choose([image, text]))?.provider, second);
  assert.equal((await choose([image], own.models.text))?.provider, "openai");
  own.models.vision.provider = first;
  assert.equal(await choose([image]), null);
  assert.equal((await choose([text]))?.apiKey, "text-key");
  own.models.vision.model = null;
  assert.equal((await choose([image]))?.apiKey, "text-key");
  assert.equal(
    await choose([text], { provider: "custom-removed", model: "chat" }),
    null,
  );
  assert.equal(
    await resolveTarget({ ...resolved, freeOnly: true }, own.models.text),
    null,
  );
});

test("discovery uses capabilities first and keeps unfamiliar chat IDs", () => {
  const models = classifyModels(
    [
      { id: "new-family-pro" },
      {
        id: "gpt-4o",
        architecture: {
          input_modalities: ["text"],
          output_modalities: ["text"],
        },
      },
      { id: "gpt-4o-2024-08-06" },
      { id: "ft:gpt-4o-mini:org:tag:id" },
      { id: "o3-mini" },
      {
        id: "vendor",
        input_modalities: ["text", "image"],
        capabilities: { tools: { supported: false } },
      },
      { id: "whisper-1" },
      { id: "gpt-image-1" },
      { id: "text-embedding-3-small" },
      { id: "another", output_modalities: ["audio"] },
    ],
    "openai",
  );
  assert.deepEqual(Object.fromEntries(models.map((m) => [m.id, m.kinds])), {
    "new-family-pro": ["text"],
    "gpt-4o": ["text"],
    "o3-mini": ["text"],
    "gpt-4o-2024-08-06": ["text", "vision"],
    "ft:gpt-4o-mini:org:tag:id": ["text", "vision"],
    vendor: ["text", "vision"],
  });
  assert.equal(models.find((m) => m.id === "vendor")?.tools, false);
  assert.deepEqual(classifyModels([{ id: "custom-chat" }], first)[0].kinds, [
    "text",
  ]);
});

test("discovery limits concurrency, shares pending requests and separates keys", async (t) => {
  let active = 0,
    peak = 0,
    calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    peak = Math.max(peak, ++active);
    await new Promise((resolve) => setTimeout(resolve, 10));
    active--;
    return Response.json({ data: [{ id: "chat" }] });
  });
  const load = (id: number, key = "a", refresh = false) =>
    listProviderModels(
      first,
      `https://host-${id}.example/v1`,
      key,
      "admin",
      refresh,
    );
  await Promise.all([
    ...Array.from({ length: 8 }, (_, i) => load(i)),
    load(0),
    load(0),
  ]);
  assert.equal(peak, 3);
  assert.equal(calls, 8);
  await load(0);
  assert.equal(calls, 8);
  await load(0, "b");
  await load(0, "a", true);
  assert.equal(calls, 10);
  const later = Date.now() + 301_000;
  t.mock.method(Date, "now", () => later);
  await load(0);
  assert.equal(calls, 11);
});

test("a failed provider lookup can be retried immediately", async (t) => {
  let attempts = 0;
  t.mock.method(globalThis, "fetch", async () =>
    ++attempts === 1
      ? new Response(null, { status: 401 })
      : Response.json({ data: [{ id: "working" }] }),
  );
  const load = () =>
    listProviderModels(first, "https://retry.example", "retry", "admin");
  await assert.rejects(load(), /rejected/);
  assert.equal((await load())[0].id, "working");
});

test("settings enforce provider limits, removal, names and endpoint binding", async () => {
  const settings = parseAiSettings({
    providers: {
      [first]: {
        name: "Saved",
        baseUrl: "https://first.example",
        apiKeyEncrypted: "stored",
      },
    },
  });
  function form() {
    const data = new FormData();
    data.set("openrouter.baseUrl", settings.providers.openrouter.baseUrl);
    data.set("text.provider", "openai");
    data.set("vision.provider", "openai");
    return data;
  }
  const remove = form();
  remove.set("removeProvider", first);
  const result = await readModelSettings(settings, "user", remove);
  assert.ok(result.ok);
  assert.equal(result.settings.providers[first], undefined);
  remove.set("text.provider", first);
  assert.equal((await readModelSettings(settings, "user", remove)).ok, false);
  const edit = form();
  edit.append("customProvider", first);
  edit.set(`${first}.name`, "OpenAI");
  edit.set(`${first}.baseUrl`, "https://other.example");
  const duplicate = await readModelSettings(settings, "user", edit);
  assert.ok(!duplicate.ok && duplicate.error.includes("unique"));
  edit.set(`${first}.name`, "Renamed");
  const moved = await readModelSettings(settings, "user", edit);
  assert.ok(!moved.ok && moved.error.includes("again"));
  const many = form();
  for (let i = 0; i < MAX_CUSTOM_PROVIDERS; i++)
    many.append(
      "customProvider",
      `custom-00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
    );
  const over = await readModelSettings(settings, "app", many);
  assert.ok(!over.ok && over.error.includes("up to"));
});
