import { createBullBoard } from "@bull-board/api";
import { BullMQAdapter } from "@bull-board/api/bullMQAdapter";
import { HonoAdapter } from "@bull-board/hono";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { backupQueue, queueConfigured } from "@/lib/queue";
import { hasRole } from "@/lib/roles";

/**
 * Bull Board: every job on the app's queues (backups and restores), for app
 * admins only. Anyone else gets a plain 404, like the admin pages.
 */

const BASE_PATH = "/api/admin/queues";

let app: Hono | null = null;

function board() {
  if (app) return app;
  const serverAdapter = new HonoAdapter(serveStatic);
  serverAdapter.setBasePath(BASE_PATH);
  createBullBoard({
    queues: [new BullMQAdapter(backupQueue(), { displayName: "Backups" })],
    serverAdapter,
    options: {
      uiConfig: {
        boardTitle: "Rewind queues",
        miscLinks: [{ text: "Back to Admin", url: "/app/admin/backups" }],
      },
    },
  });
  app = new Hono().route(BASE_PATH, serverAdapter.registerPlugin());
  return app;
}

async function handle(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || !hasRole(session.user.role, "admin") || !queueConfigured()) {
    return new Response("Not found", { status: 404 });
  }
  const upstream = await board().fetch(request);
  // A copy, since a static file's headers may be read-only. Job data names
  // users; keep it out of shared caches.
  const response = new Response(upstream.body, upstream);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
