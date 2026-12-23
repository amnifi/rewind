import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { copyAvatars, type ObjectStore } from "./avatars";

type Stored = { body: Uint8Array; contentType?: string };

function memoryStore(initial: Record<string, Stored> = {}) {
  const objects = new Map(Object.entries(initial));
  const store: ObjectStore = {
    async get(key) {
      return objects.get(key) ?? null;
    },
    async put(key, body, contentType) {
      objects.set(key, { body, contentType });
    },
  };
  return { store, objects };
}

describe("copyAvatars", () => {
  test("copies present objects with content type", async () => {
    const body = new Uint8Array([1, 2, 3]);
    const from = memoryStore({
      "avatars/u1.png": { body, contentType: "image/png" },
    });
    const to = memoryStore();
    const result = await copyAvatars(
      [{ key: "avatars/u1.png", userId: "u1" }],
      from.store,
      to.store,
    );
    assert.deepEqual(result, { copied: ["avatars/u1.png"], missing: [] });
    assert.deepEqual(to.objects.get("avatars/u1.png"), {
      body,
      contentType: "image/png",
    });
  });

  test("reports a missing source object", async () => {
    const from = memoryStore();
    const to = memoryStore();
    const result = await copyAvatars(
      [{ key: "avatars/gone.png", userId: "u2" }],
      from.store,
      to.store,
    );
    assert.deepEqual(result, {
      copied: [],
      missing: [{ key: "avatars/gone.png", userId: "u2" }],
    });
    assert.equal(to.objects.size, 0);
  });
});
