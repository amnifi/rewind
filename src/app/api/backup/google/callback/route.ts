import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { saveDriveConnection } from "@/lib/backups";
import { appUrl, exchangeDriveCode } from "@/lib/google-drive";

const STATE_COOKIE = "drive_oauth_state";
const PAGE = "/app/settings/backup";

/** Google sends the user back here after they allowed (or refused) Drive. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const back = (result: string) =>
    NextResponse.redirect(appUrl(`${PAGE}?drive=${result}`));

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.redirect(appUrl(`/login?next=${PAGE}`));
  }
  // Backups hold everything the person wrote; an admin viewing as them
  // can't point those at another Drive.
  if (session.session.impersonatedBy) {
    return NextResponse.redirect(appUrl(PAGE));
  }
  const jar = await cookies();
  const expected = jar.get(STATE_COOKIE)?.value;
  jar.delete({ name: STATE_COOKIE, path: "/api/backup/google" });
  const state = url.searchParams.get("state");
  if (
    !expected ||
    state !== expected ||
    !expected.endsWith(`.${session.user.id}`)
  ) {
    return back("expired");
  }
  const code = url.searchParams.get("code");
  if (!code) return back("cancelled");
  try {
    const { refreshToken, email } = await exchangeDriveCode(code);
    await saveDriveConnection(session.user.id, refreshToken, email);
  } catch (error) {
    console.error("[backup] Drive connect failed", error);
    return back("failed");
  }
  return back("connected");
}
