import { z } from "zod";
import { auth } from "@/lib/auth";
import { presenceFor, teamPresence, touchPresence } from "@/lib/presence";
import { hasRole } from "@/lib/roles";

const poll = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("heartbeat") }),
  z.object({
    kind: z.literal("team"),
    organizationId: z.string().min(1).max(100),
  }),
  z.object({
    kind: z.literal("admin"),
    userIds: z.array(z.string().min(1).max(100)).max(100),
  }),
]);

export type PresencePoll = z.infer<typeof poll>;

// Long-lived tabs poll a stable URL instead of build-specific Server Actions.
export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  const version = request.headers.get("x-rewind-version");
  if (!version || (site && site !== "same-origin"))
    return new Response(null, { status: 403 });
  if (version !== process.env.NEXT_PUBLIC_SW_VERSION)
    return new Response(null, { status: 409 });
  const current = await auth.api.getSession({ headers: request.headers });
  if (!current) return new Response(null, { status: 401 });
  const input = poll.safeParse(await request.json().catch(() => null));
  if (!input.success) return new Response(null, { status: 400 });
  const { user, session } = current;
  const data = input.data;
  switch (data.kind) {
    case "heartbeat":
      if (!session.impersonatedBy) await touchPresence(user.id);
      return new Response(null, { status: 204 });
    case "team":
      return Response.json(await teamPresence(data.organizationId, user));
    case "admin":
      if (!hasRole(user.role, "admin"))
        return new Response(null, { status: 404 });
      return Response.json(await presenceFor(data.userIds, { admin: true }));
  }
}
