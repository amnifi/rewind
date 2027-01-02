import { headers } from "next/headers";
import { type NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { safeNextPath } from "@/lib/auth-redirect";
import { staleAction } from "@/lib/deployment";
import { policyRedirect, readSiteSettings } from "@/lib/site-settings";

const protectedPrefix = "/app";
const authRoutes = ["/login", "/signup"];

export async function proxy(request: NextRequest) {
  if (staleAction(request, process.env.NEXT_PUBLIC_SW_VERSION)) {
    return new NextResponse(
      "Rewind has been updated. Reload the page before trying again.",
      {
        status: 409,
        headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" },
      },
    );
  }
  const { pathname } = request.nextUrl;
  const policy = policyRedirect(pathname, readSiteSettings(process.env));
  if (policy) return NextResponse.redirect(policy);

  const isRoot = pathname === "/";
  const isProtected =
    pathname === protectedPrefix || pathname.startsWith(`${protectedPrefix}/`);
  const isAuthRoute = authRoutes.includes(pathname);

  // Skip the session lookup for routes that don't depend on auth.
  if (!isRoot && !isProtected && !isAuthRoute) {
    return NextResponse.next();
  }

  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (isRoot) {
    const target = session ? "/app" : "/login";
    return NextResponse.redirect(new URL(target, request.url));
  }

  if (isProtected && !session) {
    // Come back here after logging in (invitation links, deep links).
    const login = new URL("/login", request.url);
    if (pathname !== protectedPrefix) {
      login.searchParams.set("next", pathname + request.nextUrl.search);
    }
    return NextResponse.redirect(login);
  }

  // A signed OAuth query (`sig`) means the provider sent the user here on
  // purpose, e.g. `prompt=login`; let the page continue that flow.
  if (isAuthRoute && session && !request.nextUrl.searchParams.has("sig")) {
    const next = safeNextPath(request.nextUrl.searchParams.get("next"));
    return NextResponse.redirect(new URL(next ?? "/app", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    // Exclude API routes, Next internals, and static files
    "/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|svg|webp|ico)$).*)",
  ],
};
