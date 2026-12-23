import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/lib/auth";
import { hasRole } from "@/lib/roles";

// One session lookup per request, however many components ask for it.
export const getCurrentSession = cache(async () => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    redirect("/login");
  }
  return session;
});

export async function getCurrentUser() {
  return (await getCurrentSession()).user;
}

/** 404 for anyone who isn't an app admin, so the page's existence stays quiet. */
export async function requireAdmin() {
  const session = await getCurrentSession();
  if (!hasRole(session.user.role, "admin")) {
    notFound();
  }
  return session;
}
