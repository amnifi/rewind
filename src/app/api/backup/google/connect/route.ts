import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { backupsAvailability } from "@/lib/backups";
import { appUrl, driveAuthUrl } from "@/lib/google-drive";

const STATE_COOKIE = "drive_oauth_state";
const PAGE = "/app/settings/backup";

/** Sends the user to Google to allow Rewind to keep backups in their Drive. */
export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.redirect(appUrl(`/login?next=${PAGE}`));
  }
  // Backups hold everything the person wrote; an admin viewing as them
  // can't point those at another Drive.
  if (session.session.impersonatedBy) {
    return NextResponse.redirect(appUrl(PAGE));
  }
  if (backupsAvailability()) {
    return NextResponse.redirect(appUrl(PAGE));
  }
  // Ties the callback to this browser and this user.
  const state = `${crypto.randomUUID()}.${session.user.id}`;
  (await cookies()).set(STATE_COOKIE, state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/backup/google",
    maxAge: 600,
  });
  return NextResponse.redirect(driveAuthUrl(state));
}
