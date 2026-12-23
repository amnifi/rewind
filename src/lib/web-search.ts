import { type OutboundTrust, outboundFetch } from "@/lib/outbound";

/**
 * Web search through a user's own SearXNG, over its JSON API. Server-only:
 * the target carries decrypted secrets.
 *
 * Behind OAuth the bearer token is minted with a client-credentials grant
 * and kept in memory until shortly before it expires; a search the proxy
 * turns away (a redirect to its login page, or a 401) drops it and tries
 * once more with a fresh one.
 */

export type OAuthClient = {
  tokenUrl: string;
  clientId: string;
  clientSecret: string;
  scope: string | null;
};

/** SearXNG, ready to call: its root and how to get past its guard. */
export type WebSearchTarget = {
  baseUrl: string;
  /** Whose address it is, which decides whether it may be internal. */
  trust: OutboundTrust;
  auth:
    | { type: "none" }
    | { type: "bearer"; token: string }
    | ({ type: "oauth" } & OAuthClient);
};

const TOKEN_TIMEOUT_MS = 15_000;
const SEARCH_TIMEOUT_MS = 20_000;
/** A token this close to expiry is treated as gone. */
const TOKEN_SLACK_MS = 60_000;
const RESULTS_MAX = 10;
const SNIPPET_MAX = 500;

export class WebSearchError extends Error {}

/**
 * Why a fetch threw, in a few words: a timeout, or the network error code
 * (ENOTFOUND, ECONNREFUSED, a TLS failure…) undici keeps in `cause`.
 */
export function networkReason(error: unknown): string {
  if (!(error instanceof Error)) return "unknown error";
  if (error.name === "TimeoutError") return "timed out";
  const cause = error.cause as { code?: unknown; message?: unknown } | null;
  if (cause && typeof cause.code === "string") return cause.code;
  if (cause && typeof cause.message === "string") return cause.message;
  return error.message;
}

type CachedToken = { token: string; expiresAt: number };
const tokens = new Map<string, CachedToken>();

function tokenKey(oauth: OAuthClient): string {
  // The scope is part of the key: a token minted for other scopes (or
  // another Zitadel project) would be refused by the proxy.
  return [
    oauth.tokenUrl,
    oauth.clientId,
    oauth.clientSecret,
    oauth.scope ?? "",
  ].join("\n");
}

async function mintToken(
  oauth: OAuthClient,
  trust: OutboundTrust,
): Promise<string> {
  const key = tokenKey(oauth);
  const cached = tokens.get(key);
  if (cached && Date.now() < cached.expiresAt - TOKEN_SLACK_MS) {
    return cached.token;
  }
  let response: Response;
  try {
    response = await outboundFetch(trust)(oauth.tokenUrl, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${oauth.clientId}:${oauth.clientSecret}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        ...(oauth.scope ? { scope: oauth.scope } : {}),
      }),
      signal: AbortSignal.timeout(TOKEN_TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (error) {
    console.error("web search token request failed", error);
    throw new WebSearchError(
      `The search sign-in server could not be reached (${networkReason(error)}).`,
    );
  }
  const body = (await response.json().catch(() => null)) as {
    access_token?: unknown;
    expires_in?: unknown;
    error?: unknown;
    error_description?: unknown;
  } | null;
  if (!response.ok || typeof body?.access_token !== "string") {
    // The OAuth error says what's wrong, e.g. Zitadel's
    // "Errors.User.Machine.Secret.Invalid" for a wrong or rotated secret.
    const reason = [body?.error, body?.error_description]
      .map((part) => text(part, 200))
      .filter(Boolean)
      .join(": ");
    throw new WebSearchError(
      `The search sign-in server refused the client credentials (${response.status}${reason ? `, ${reason}` : ""}).`,
    );
  }
  const seconds =
    typeof body.expires_in === "number" && body.expires_in > 0
      ? body.expires_in
      : 300;
  tokens.set(key, {
    token: body.access_token,
    expiresAt: Date.now() + seconds * 1000,
  });
  return body.access_token;
}

export const SEARCH_CATEGORIES = ["general", "news", "it", "science"] as const;
export const SEARCH_TIME_RANGES = ["day", "week", "month", "year"] as const;

export type WebSearchQuery = {
  query: string;
  categories?: (typeof SEARCH_CATEGORIES)[number][];
  timeRange?: (typeof SEARCH_TIME_RANGES)[number];
  language?: string;
  page?: number;
};

export type WebSearchResult = {
  title: string;
  url: string;
  snippet: string;
  publishedDate: string | null;
};

export type WebSearchAnswer = {
  query: string;
  results: WebSearchResult[];
  answers: string[];
  suggestions: string[];
};

const text = (value: unknown, max: number) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

/** SearXNG's JSON, cut down to what a model needs to read. */
export function shapeResults(query: string, body: unknown): WebSearchAnswer {
  const raw = (body ?? {}) as {
    results?: unknown;
    answers?: unknown;
    suggestions?: unknown;
  };
  const results = (Array.isArray(raw.results) ? raw.results : [])
    .flatMap((item): WebSearchResult[] => {
      const r = (item ?? {}) as Record<string, unknown>;
      const url = text(r.url, 2000);
      if (!/^https?:\/\//i.test(url)) return [];
      return [
        {
          title: text(r.title, 300),
          url,
          snippet: text(r.content, SNIPPET_MAX),
          publishedDate: text(r.publishedDate, 40) || null,
        },
      ];
    })
    .slice(0, RESULTS_MAX);
  const strings = (value: unknown, max: number) =>
    (Array.isArray(value) ? value : [])
      .map((v) =>
        typeof v === "string"
          ? v
          : text((v as { answer?: unknown } | null)?.answer, SNIPPET_MAX),
      )
      .filter(Boolean)
      .slice(0, max);
  return {
    query,
    results,
    answers: strings(raw.answers, 3),
    suggestions: strings(raw.suggestions, 5),
  };
}

export async function searchWeb(
  target: WebSearchTarget,
  ask: WebSearchQuery,
): Promise<WebSearchAnswer> {
  const params = new URLSearchParams({ q: ask.query, format: "json" });
  if (ask.categories?.length)
    params.set("categories", ask.categories.join(","));
  if (ask.timeRange) params.set("time_range", ask.timeRange);
  if (ask.language) params.set("language", ask.language);
  if (ask.page && ask.page > 1) params.set("pageno", String(ask.page));
  const url = `${target.baseUrl}/search?${params}`;

  const send = async () => {
    const headers: Record<string, string> = { Accept: "application/json" };
    const { auth } = target;
    if (auth.type === "bearer") headers.Authorization = `Bearer ${auth.token}`;
    if (auth.type === "oauth") {
      headers.Authorization = `Bearer ${await mintToken(auth, target.trust)}`;
    }
    try {
      return await outboundFetch(target.trust)(url, {
        headers,
        // A redirect is an auth proxy sending us to its login page.
        redirect: "manual",
        signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
        cache: "no-store",
      });
    } catch (error) {
      console.error("web search request failed", error);
      throw new WebSearchError(
        error instanceof Error && error.name === "TimeoutError"
          ? "Web search took too long. Try again."
          : `The search server could not be reached (${networkReason(error)}).`,
      );
    }
  };

  let response = await send();
  const turnedAway = (status: number) =>
    status === 401 || (status >= 300 && status < 400);
  if (turnedAway(response.status) && target.auth.type === "oauth") {
    tokens.delete(tokenKey(target.auth));
    response = await send();
  }
  if (turnedAway(response.status)) {
    throw new WebSearchError(
      "The search server turned the request away: its credentials are missing or wrong.",
    );
  }
  if (response.status === 403) {
    throw new WebSearchError(
      "The search server doesn't allow JSON results. Add json to search.formats in SearXNG's settings.yml.",
    );
  }
  if (response.status === 429) {
    throw new WebSearchError(
      "The search engines are rate-limiting. Try again in a while.",
    );
  }
  if (!response.ok) {
    throw new WebSearchError(`Web search failed (${response.status}).`);
  }
  const body = await response.json().catch(() => null);
  if (!body || typeof body !== "object") {
    throw new WebSearchError(
      "The search server sent back something unreadable.",
    );
  }
  return shapeResults(ask.query, body);
}
