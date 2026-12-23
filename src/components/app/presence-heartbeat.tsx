"use client";

import { useEffect } from "react";
import { presenceHeartbeat } from "@/app/app/presence-actions";
import { HEARTBEAT_MS } from "@/lib/presence-time";

/**
 * Tells the server this person is here while the app is open and visible.
 * A hidden tab goes quiet, so it reads as offline a couple of minutes later.
 */
export function PresenceHeartbeat() {
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;

    function beat() {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      presenceHeartbeat().catch(() => {});
    }

    function sync() {
      clearInterval(timer);
      if (document.visibilityState !== "visible") return;
      beat();
      timer = setInterval(beat, HEARTBEAT_MS);
    }

    sync();
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("online", sync);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("online", sync);
    };
  }, []);

  return null;
}
