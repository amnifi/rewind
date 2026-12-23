import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import { listProviderModels } from "@/lib/ai-models";
import { internalHosts, outboundFetch } from "@/lib/outbound";
import { readWebPage } from "@/lib/web-page";
import { searchWeb } from "@/lib/web-search";

let server: Server;
let port = 0;
let hits: string[] = [];

before(async () => {
  server = createServer((request, response) => {
    hits.push(`${request.headers.host}${request.url}`);
    if (request.url === "/away") {
      response.writeHead(302, { location: `http://127.0.0.1:${port}/inside` });
      return response.end();
    }
    response.setHeader("content-type", "application/json");
    response.end(JSON.stringify({ data: [{ id: "inside" }], results: [] }));
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  port = (server.address() as AddressInfo).port;
});
after(() => server.close());

function reset(allowed = "") {
  hits = [];
  process.env.INTERNAL_HOSTS = allowed;
}

test("a user's address can't reach this machine, by number or by name", async () => {
  reset();
  for (const host of ["127.0.0.1", "localhost", "[::ffff:127.0.0.1]"]) {
    const url = `http://${host}:${port}`;
    await assert.rejects(outboundFetch("user")(url), host);
    await assert.rejects(
      listProviderModels("openrouter", url, null, "user"),
      host,
    );
    await assert.rejects(
      searchWeb(
        { baseUrl: url, auth: { type: "none" }, trust: "user" },
        { query: "q" },
      ),
      host,
    );
    await assert.rejects(readWebPage(url), host);
  }
  assert.deepEqual(hits, []);
});

test("INTERNAL_HOSTS opens the listed host only, not where it redirects", async () => {
  reset(`localhost:${port}`);
  const ok = await outboundFetch("user")(`http://localhost:${port}/`);
  assert.equal(ok.status, 200);
  await assert.rejects(outboundFetch("user")(`http://localhost:${port}/away`));
  assert.deepEqual(hits, [`localhost:${port}/`, `localhost:${port}/away`]);
});

test("INTERNAL_HOSTS doesn't open anything to pages a model picks", async () => {
  reset("localhost");
  await assert.rejects(outboundFetch("public")(`http://localhost:${port}/`));
  assert.deepEqual(hits, []);
});

test("an admin's address may be internal", async () => {
  reset();
  const models = await listProviderModels(
    "openrouter",
    `http://127.0.0.1:${port}`,
    null,
    "admin",
  );
  assert.deepEqual(
    models.map((m) => m.id),
    ["inside"],
  );
});

test("INTERNAL_HOSTS is read as a trimmed, lower-case list", () => {
  assert.deepEqual(
    [...internalHosts(" SearXNG:8080, ,ollama ")],
    ["searxng:8080", "ollama"],
  );
});
