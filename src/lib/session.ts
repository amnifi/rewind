import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/lib/auth";
import { hasRole } from "@/lib/roles";

// One session lookup per request, however many components ask for it.
const lookUpSession = cache(async () =>
  auth.api.getSession({ headers: await headers() }),
);

export const getCurrentSession = cache(async () => {
  const session = await lookUpSession();
  if (!session) {
    redirect("/login");
  }
  return session;
});

export async function getCurrentUser() {
  return (await getCurrentSession()).user;
}

/**
 * Who to link analytics to: the signed-in person's random id, or null. Not
 * while an admin is viewing as them, whose visits aren't theirs.
 */
export async function analyticsPersonId(): Promise<string | null> {
  try {
    const current = await lookUpSession();
    return current && !current.session.impersonatedBy ? current.user.id : null;
  } catch {
    return null; // Analytics never breaks a page.
  }
}

/** 404 for anyone who isn't an app admin, so the page's existence stays quiet. */
export async function requireAdmin() {
  const session = await getCurrentSession();
  if (!hasRole(session.user.role, "admin")) {
    notFound();
  }
  return session;
}
