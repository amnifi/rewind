import { type LookupOptions, lookup } from "node:dns";
import { isIP } from "node:net";
import { Agent, buildConnector, fetch as undiciFetch } from "undici";
import { isPrivateAddress } from "@/lib/network-address";

/**
 * Server-only: fetch for addresses people type in, or a model picks. Such a
 * request leaves from inside the server's own network, so left alone it
 * could read the database console, a cloud metadata service or any other
 * machine nearby. The check sits on the connection itself, so it also covers
 * redirects and names that resolve to something else a moment later.
 */

/**
 * Whose address it is:
 * - `public`: picked by a model. Public addresses only.
 * - `user`: typed by a user. Public addresses, plus the hosts the operator
 *   lists in `INTERNAL_HOSTS`.
 * - `admin`: set by an admin for the whole server. Anything goes.
 */
export type OutboundTrust = "public" | "user" | "admin";

export class PrivateAddressError extends Error {
  readonly code = "not a public address";
  constructor() {
    super("That address isn't on the public internet.");
  }
}

/** `INTERNAL_HOSTS`: comma-separated `host` or `host:port` entries. */
export function internalHosts(value: string | undefined): Set<string> {
  return new Set(
    (value ?? "")
      .split(",")
      .map((entry) => entry.trim().toLowerCase())
      .filter(Boolean),
  );
}

type LookupCallback = (
  error: Error | null,
  address: string | { address: string; family: number }[],
  family?: number,
) => void;

/** `dns.lookup` that fails when any answer is a private address. */
function publicLookup(
  hostname: string,
  options: LookupOptions,
  callback: LookupCallback,
) {
  lookup(hostname, { ...options, all: true }, (error, found) => {
    if (error) return callback(error, []);
    if (!found.length || found.some((f) => isPrivateAddress(f.address))) {
      return callback(new PrivateAddressError(), []);
    }
    if (options.all) return callback(null, found);
    callback(null, found[0].address, found[0].family);
  });
}

const CONNECT_TIMEOUT_MS = 10_000;

function guardedAgent(allowed: Set<string>) {
  const open = buildConnector({ timeout: CONNECT_TIMEOUT_MS });
  const guarded = buildConnector({
    timeout: CONNECT_TIMEOUT_MS,
    lookup: publicLookup as never,
  });
  return new Agent({
    connect(options, callback) {
      const host = options.hostname.replace(/^\[|\]$/g, "").toLowerCase();
      const port = options.port || (options.protocol === "https:" ? 443 : 80);
      if (allowed.has(host) || allowed.has(`${host}:${port}`)) {
        return open(options, callback);
      }
      // An address written out is never looked up, so it is checked here.
      if (isIP(host) && isPrivateAddress(host)) {
        return callback(new PrivateAddressError(), null);
      }
      return guarded(options, callback);
    },
  });
}

const agents = new Map<string, Agent>();

/** The fetch to use for an address with this much trust behind it. */
export function outboundFetch(trust: OutboundTrust): typeof fetch {
  if (trust === "admin") return fetch;
  const list = trust === "user" ? (process.env.INTERNAL_HOSTS ?? "") : "";
  let dispatcher = agents.get(list);
  if (!dispatcher) {
    dispatcher = guardedAgent(internalHosts(list));
    agents.set(list, dispatcher);
  }
  return ((input: string | URL, init?: RequestInit) => {
    // undici's own fetch: Node's built-in one only takes an agent from the
    // undici version it was built with. `cache` is Next.js' and means nothing
    // here, since these requests never go through its cache.
    const { cache: _cache, ...rest } = init ?? {};
    return undiciFetch(input, { ...rest, dispatcher } as never);
  }) as unknown as typeof fetch;
}
