/** Presence timing and types, safe to import in the browser. */

/** How often an open, visible app reports in. */
export const HEARTBEAT_MS = 60 * 1000;

/** Seen within this long counts as online: a missed beat or two is fine. */
export const ONLINE_WINDOW_MS = 2.5 * HEARTBEAT_MS;

export type Presence = {
  /** ISO time; null when never seen, or hidden from this viewer. */
  lastSeenAt: string | null;
  online: boolean;
  /** The user's own choice; admins see past it. */
  showOnline: boolean;
};

export function isOnline(lastSeenAt: Date | null, now = Date.now()) {
  return lastSeenAt !== null && now - lastSeenAt.getTime() < ONLINE_WINDOW_MS;
}
