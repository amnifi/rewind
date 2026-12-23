import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import {
  isSnoozeTime,
  markReminderDone,
  snoozeReminder,
} from "@/lib/reminders";

const SNOOZE_MS = 60 * 60 * 1000;

const bodySchema = z.object({
  action: z.enum(["done", "snooze"]),
  /** Snooze until this moment instead of an hour on. */
  until: z.iso.datetime({ offset: true }).optional(),
});

/**
 * The reminder notification's Done and Snooze buttons (public/sw.js). The
 * service worker calls this with the browser's own cookies, so the session
 * decides whose reminder it may touch.
 */
export async function POST(
  request: Request,
  { params }: RouteContext<"/api/reminders/[id]">,
) {
  // Only the app itself (its worker or pages) may call this.
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  const until = parsed.data.until
    ? new Date(parsed.data.until)
    : new Date(Date.now() + SNOOZE_MS);
  if (parsed.data.action === "snooze" && !isSnoozeTime(until)) {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  const { id } = await params;
  const ref = decodeURIComponent(id);
  const userId = session.user.id;
  const updated =
    parsed.data.action === "done"
      ? await markReminderDone(userId, ref, true)
      : await snoozeReminder(userId, ref, until);
  if (!updated) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
