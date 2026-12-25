import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import { sendForget } from "@/lib/analytics-forget";

let server: Server;
let env: Record<string, string>;
let status = 200;
let hits: { url?: string; auth?: string; body: unknown }[] = [];

before(async () => {
  server = createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += chunk;
    hits.push({
      url: request.url,
      auth: request.headers.authorization,
      body: JSON.parse(body),
    });
    response.writeHead(status).end("{}");
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const { port } = server.address() as AddressInfo;
  env = {
    ANALYTICS_SRC: `http://127.0.0.1:${port}/a.js`,
    ANALYTICS_SITE: "app",
    ANALYTICS_FORGET_TOKEN: "t".repeat(32),
  };
});
after(() => {
  server.close();
});

test("asks the analytics server to delete one person", async () => {
  hits = [];
  await sendForget("user-1", env);
  assert.deepEqual(hits, [
    {
      url: "/api/analytics/forget",
      auth: `Bearer ${"t".repeat(32)}`,
      body: { site: "app", id: "user-1" },
    },
  ]);
});

test("throws when refused, so the job is tried again", async () => {
  status = 503;
  await assert.rejects(sendForget("user-1", env), /503/);
  status = 200;
});

test("asks nothing without a token", async () => {
  hits = [];
  await sendForget("user-1", { ...env, ANALYTICS_FORGET_TOKEN: "" });
  assert.deepEqual(hits, []);
});
