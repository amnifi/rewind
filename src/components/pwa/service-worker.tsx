"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
// Loaded here so the install prompt is caught on whatever page fires it.
import "./device";

/**
 * Registers public/sw.js. The build version in its URL makes each deploy
 * install a fresh worker with a fresh cache.
 */
export function ServiceWorker() {
  const router = useRouter();

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register(`/sw.js?v=${process.env.NEXT_PUBLIC_SW_VERSION}`, {
        scope: "/",
        updateViaCache: "none",
      })
      .catch((error) => {
        console.error("[sw] registration failed", error);
      });

    // A clicked notification asks an open tab to go to its page.
    const onMessage = (event: MessageEvent) => {
      const { type, url } = event.data ?? {};
      if (type === "navigate" && typeof url === "string") router.push(url);
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () =>
      navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [router]);

  return null;
}
