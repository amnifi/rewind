"use client";

import { WifiOffIcon } from "lucide-react";
import { IconTile } from "@/components/brand/primitives";
import { useOffline } from "@/hooks/use-offline";

/** Shown while the browser reports it is offline. */
export function OfflineBanner() {
  const offline = useOffline();
  if (!offline) return null;

  return (
    <output
      aria-label="Offline"
      className="flex animate-fade items-center gap-3 border-b border-b-info/30 bg-background px-4 py-2 text-sm shadow-[inset_3px_0_0_var(--info)] sm:px-6"
    >
      <IconTile icon={WifiOffIcon} tone="info" size="xs" />
      {/* The editors keep unsaved edits and send them on reconnect. */}
      <p className="min-w-0 flex-1">
        <span className="font-bold">You're offline.</span>{" "}
        <span className="text-muted-foreground">
          Edits will save when you reconnect.
        </span>
      </p>
    </output>
  );
}
