"use client";

import { useEffect } from "react";
import { syncCycleTimeZone } from "@/app/app/cycle/actions";

export function CycleTimeZone() {
  useEffect(() => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (zone)
      void syncCycleTimeZone(zone).catch(() => {
        console.warn("Could not sync the Cycle time zone.");
      });
  }, []);
  return null;
}
