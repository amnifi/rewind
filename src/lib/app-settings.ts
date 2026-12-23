import { eq } from "drizzle-orm";
import { db } from "@/db";
import { appSettings } from "@/db/schema";

const ROW_ID = "default";

/** Whether anyone may create an account from the sign-up page. */
export async function isSignupEnabled() {
  const [row] = await db
    .select({ signupEnabled: appSettings.signupEnabled })
    .from(appSettings)
    .where(eq(appSettings.id, ROW_ID))
    .limit(1);
  return row?.signupEnabled ?? true;
}

export async function setSignupEnabled(signupEnabled: boolean) {
  await db
    .insert(appSettings)
    .values({ id: ROW_ID, signupEnabled })
    .onConflictDoUpdate({ target: appSettings.id, set: { signupEnabled } });
}

/** Cloudflare Turnstile site key, or null when the check is switched off. */
export function turnstileSiteKey() {
  return process.env.TURNSTILE_SITE_KEY || null;
}

/** Whether Google sign-in is configured on this server. */
export function isGoogleEnabled() {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET,
  );
}
