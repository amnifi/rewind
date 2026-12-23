"use client";

import { formatDistanceToNowStrict } from "date-fns";
import { useEffect, useState } from "react";
import { StatusPill } from "@/components/brand/primitives";
import { isOnline, type Presence } from "@/lib/presence-time";

/** A clock for relative times, started after hydration so markup matches. */
function useNow(everyMs = 30 * 1000) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return now;
}

/** Online right now, judged on this device's clock so it ages on screen. */
export function usePresenceOnline(presence: Presence | undefined) {
  const now = useNow();
  if (!presence?.lastSeenAt) return false;
  if (now === null) return presence.online;
  return isOnline(new Date(presence.lastSeenAt), now);
}

/** "Online" pill, or how long ago they were last here. Nothing if hidden. */
export function PresenceStatus({
  presence,
  showNever = false,
}: {
  presence: Presence | undefined;
  /** Say "Never signed in" for people never seen (admin view). */
  showNever?: boolean;
}) {
  const now = useNow();
  const online = usePresenceOnline(presence);
  if (!presence?.lastSeenAt) {
    return showNever ? (
      <span className="text-xs text-muted-foreground">Never seen</span>
    ) : null;
  }
  if (online) {
    return (
      <StatusPill tone="success" dot>
        Online
      </StatusPill>
    );
  }
  if (now === null) return null;
  return (
    <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
      Last seen{" "}
      {formatDistanceToNowStrict(new Date(presence.lastSeenAt), {
        addSuffix: true,
      })}
    </span>
  );
}
