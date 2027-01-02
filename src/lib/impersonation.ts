/**
 * What an admin can't do while viewing the app as someone else: anything
 * that gives lasting access to the account, or changes how its owner gets
 * in. Those would outlive the hour an impersonation lasts, and the owner
 * would see them as their own doing.
 */

export const IMPERSONATING = "IMPERSONATING";
export const IMPERSONATING_MESSAGE =
  "That can't be done while viewing as someone. Stop viewing as them first.";

const BLOCKED_PATHS = new Set([
  // Connecting an app. `authorize` is here because it skips the consent page
  // for an app the person already approved.
  "/oauth2/authorize",
  "/oauth2/consent",
  "/oauth2/continue",
  // How the owner signs in.
  "/change-email",
  "/change-password",
  "/request-password-reset",
  "/reset-password",
  "/set-password",
  "/delete-user",
  "/link-social",
  "/oauth2/link",
  "/unlink-account",
  "/get-access-token",
  "/refresh-token",
  // Bringing someone into the owner's team.
  "/organization/invite-member",
  "/organization/update-member-role",
]);

/** Every endpoint of these: API keys, and agents with their hosts. */
const BLOCKED_PREFIXES = ["/api-key/", "/agent/", "/host/"];

export function blockedWhileImpersonating(path: string | undefined): boolean {
  if (!path) return false;
  return (
    BLOCKED_PATHS.has(path) ||
    BLOCKED_PREFIXES.some((prefix) => path.startsWith(prefix))
  );
}
