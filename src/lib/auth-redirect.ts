import type { useRouter } from "next/navigation";

function hasUnsafeChar(value: string) {
  for (const char of value) {
    const code = char.charCodeAt(0);
    if (code <= 0x1f || code === 0x7f || char === "\\") return true;
  }
  return false;
}

/**
 * Only same-origin paths. Browsers strip tabs/newlines from URLs, so
 * `/\t/host` would become `//host`; parse like a browser and compare origins.
 */
export function safeNextPath(value: string | null | undefined) {
  if (!value?.startsWith("/") || hasUnsafeChar(value)) return null;
  try {
    const base = "http://localhost";
    const url = new URL(value, base);
    if (url.origin !== base || url.pathname.startsWith("//")) return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}

/**
 * The pending `?next=` on this auth page (an invitation, an agent approval),
 * for links emailed from it, like the verification link; null if none.
 */
export function pendingNextPath() {
  return safeNextPath(new URLSearchParams(window.location.search).get("next"));
}

/** Auth-page link that keeps a pending `?next=` (e.g. an invitation). */
export function authSwitchHref(path: "/login" | "/signup") {
  const next = safeNextPath(
    new URLSearchParams(window.location.search).get("next"),
  );
  return next ? `${path}?next=${encodeURIComponent(next)}` : path;
}

/**
 * Where to go once sign-in or sign-up succeeds. Mid-OAuth (an MCP client
 * asking for access) the server answers with the next step's URL; otherwise
 * honour `?next=` from the proxy, falling back to the app home.
 */
export function continueAfterAuth(
  data: unknown,
  router: ReturnType<typeof useRouter>,
) {
  if (
    data &&
    typeof data === "object" &&
    "redirect" in data &&
    data.redirect &&
    "url" in data &&
    typeof data.url === "string"
  ) {
    window.location.href = data.url;
    return;
  }
  const next = new URLSearchParams(window.location.search).get("next");
  router.replace(safeNextPath(next) ?? "/app");
  router.refresh();
}
