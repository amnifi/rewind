import { APIError } from "better-auth/api";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { account } from "@/db/schema";
import { isSignupEnabled } from "@/lib/app-settings";

export async function requireOpenSignup() {
  if (!(await isSignupEnabled())) {
    throw APIError.from("FORBIDDEN", {
      code: "signup_disabled",
      message: "Sign-up is turned off. Ask an admin for an account.",
    });
  }
}

/** Recheck when OAuth returns. The admin may have closed signup since
 * the redirect. Only the admin endpoint creates pre-verified users. */
export async function beforeUserCreate<T extends { emailVerified: boolean }>(
  user: T,
  ctx: { path?: string } | null,
) {
  if (ctx?.path === "/admin/create-user") {
    return { data: { ...user, emailVerified: true } };
  }
  await requireOpenSignup();
}

/** Ignore retired providers and credential rows without a password. */
export async function loginMethods(userId: string) {
  const rows = await db
    .select({
      id: account.id,
      provider: account.providerId,
      hasPassword: sql<boolean>`coalesce(${account.password}, '') <> ''`,
    })
    .from(account)
    .where(eq(account.userId, userId));
  return {
    google: rows.find((row) => row.provider === "google")?.id ?? null,
    hasPassword: rows.some(
      (row) => row.provider === "credential" && row.hasPassword,
    ),
  };
}

/** Better Auth checks ownership and freshness before deleting the linked row.
 * Keep the password as a stable fallback, even for simultaneous unlinks. */
export async function protectLoginMethod(
  target: { userId: string; providerId: string },
  ctx: { path?: string } | null,
) {
  if (ctx?.path !== "/unlink-account") return;
  if (
    target.providerId === "credential" ||
    !(await loginMethods(target.userId)).hasPassword
  ) {
    throw APIError.from("BAD_REQUEST", {
      code: "FAILED_TO_UNLINK_LAST_ACCOUNT",
      message: "Keep your sign-in method connected until you have a password.",
    });
  }
}

export function passwordRecovery(
  baseURL: string,
  deliver: (mail: { to: string; subject: string; text: string }) => void,
) {
  return {
    revokeSessionsOnPasswordReset: true,
    resetPasswordTokenExpiresIn: 30 * 60,
    sendResetPassword: async ({
      user,
      token,
    }: {
      user: { email: string };
      token: string;
    }) => {
      // Keep the token out of request logs and ignore caller-supplied redirects.
      const link = new URL("/reset-password", baseURL);
      link.hash = token;
      deliver({
        to: user.email,
        subject: "Set your Rewind password",
        text: `Use this link within 30 minutes to set a password for your existing Rewind account:\n\n${link.href}\n\nIf you didn't request this, you can ignore this email.`,
      });
    },
  };
}
