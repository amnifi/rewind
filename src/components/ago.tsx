"use client";

import { formatDistanceToNow } from "date-fns";
import { useSyncExternalStore } from "react";

const noSubscribe = () => () => {};

/** False on the server and while hydrating, true after. */
export function useInBrowser() {
  return useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );
}

export const ago = (iso: string | Date) =>
  formatDistanceToNow(new Date(iso), { addSuffix: true });

/**
 * "3 minutes ago". Times depend on the clock and the viewer's time zone, so
 * they're left out of the server's HTML and filled in once in the browser.
 */
export function Ago({ iso }: { iso: string | Date }) {
  return useInBrowser() ? ago(iso) : " ";
}
