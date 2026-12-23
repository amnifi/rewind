import type { GenericOAuthConfig } from "better-auth/plugins";

type NotesEnv = {
  [key: string]: string | undefined;
  NOTES_URL?: string;
  NOTES_CLIENT_ID?: string;
  NOTES_CLIENT_SECRET?: string;
};

/**
 * Generic OAuth settings for "Continue with Notes", or null until all three
 * of `NOTES_URL`, `NOTES_CLIENT_ID` and `NOTES_CLIENT_SECRET` are set. Takes
 * the environment as an argument so it stays pure.
 */
export function notesOAuthConfig(env: NotesEnv): GenericOAuthConfig | null {
  const { NOTES_URL, NOTES_CLIENT_ID, NOTES_CLIENT_SECRET } = env;
  if (!NOTES_URL || !NOTES_CLIENT_ID || !NOTES_CLIENT_SECRET) return null;
  return {
    providerId: "notes",
    clientId: NOTES_CLIENT_ID,
    clientSecret: NOTES_CLIENT_SECRET,
    discoveryUrl: `${NOTES_URL.replace(/\/+$/, "")}/.well-known/openid-configuration`,
    scopes: ["openid", "profile", "email", "offline_access", "rewind:read"],
    pkce: true,
    // Notes users join through an existing account or Settings > Account,
    // never by signing up here, so the sign-up switch always applies.
    disableImplicitSignUp: true,
  };
}

/** Whether Notes sign-in is configured in this environment. */
export const notesSignInEnabled = notesOAuthConfig(process.env) !== null;

/**
 * A verified email from Notes (or Google) joins the Rewind account with the
 * same address instead of failing or creating a duplicate.
 */
export const NOTES_ACCOUNT_LINKING: {
  enabled: boolean;
  trustedProviders: string[];
} = {
  enabled: true,
  trustedProviders: ["google", "notes"],
};
