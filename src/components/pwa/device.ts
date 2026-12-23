"use client";

import { useSyncExternalStore } from "react";

/** Chromium's install event; not in the DOM typings. */
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

let installPrompt: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => {
  for (const listener of listeners) listener();
};

// Listen from module load: the event can fire before any component mounts,
// and it doesn't fire again.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    installPrompt = event as InstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    installPrompt = null;
    notify();
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The deferred install prompt, once the browser offers one (Chromium only). */
export function useInstallPrompt() {
  const prompt = useSyncExternalStore(
    subscribe,
    () => installPrompt,
    () => null,
  );
  return prompt
    ? async () => {
        await prompt.prompt();
        const { outcome } = await prompt.userChoice;
        // A prompt can only be shown once.
        installPrompt = null;
        notify();
        return outcome === "accepted";
      }
    : null;
}

export type Device = {
  /** Running as the installed app rather than in a browser tab. */
  standalone: boolean;
  /** iPhone or iPad: install and push go through the Share sheet. */
  ios: boolean;
  /** This browser can receive Web Push. */
  push: boolean;
};

export function readDevice(): Device {
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    // iOS Safari's own flag.
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const ios =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    // iPadOS reports itself as a Mac.
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const push =
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window;
  return { standalone, ios, push };
}

let device: Device | null = null;

/** Facts about this browser; null during server rendering and hydration. */
export function useDevice() {
  return useSyncExternalStore(
    () => () => {},
    () => {
      device ??= readDevice();
      return device;
    },
    () => null,
  );
}
