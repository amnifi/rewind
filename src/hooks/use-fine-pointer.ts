import { useSyncExternalStore } from "react";

const query = "(pointer: fine)";

function subscribe(onChange: () => void) {
  const mql = window.matchMedia(query);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}

/**
 * True with a mouse or trackpad. Gate `autoFocus` on it, so opening something
 * on a phone doesn't throw the keyboard over it.
 */
export function useFinePointer() {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}
