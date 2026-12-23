import { WifiOffIcon } from "lucide-react";
import type { Metadata } from "next";
import { ErrorScreen, ErrorState } from "@/components/error-state";
import { ReloadOnOnline } from "./reload-on-online";

export const metadata: Metadata = { title: "Offline" };

/** Served by the service worker when a page can't be loaded offline. */
export default function Offline() {
  return (
    <ErrorScreen>
      <ErrorState
        icon={WifiOffIcon}
        tone="info"
        code="Offline"
        title="You're offline"
        description="This page isn't available without a connection. Nothing you saved is lost, and the page reloads by itself once you're back online."
        actions={<ReloadOnOnline />}
      />
    </ErrorScreen>
  );
}
