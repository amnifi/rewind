"use client";

import { useCallback, useState, useSyncExternalStore } from "react";

/**
 * A tiny keyed store that lets a page and the library panel beside it share
 * a little view state (the reminders tab, a category filter) and lets the
 * page publish what the panel lists (its groups and categories). Values
 * live for the tab's session; a page clears what it published when it
 * leaves (or is hidden by Activity), so the panel never shows stale data.
 */
const values = new Map<string, unknown>();
const listeners = new Map<string, Set<() => void>>();

function subscribe(key: string, listener: () => void) {
  let set = listeners.get(key);
  if (!set) {
    set = new Set();
    listeners.set(key, set);
  }
  set.add(listener);
  return () => {
    set.delete(listener);
  };
}

function emit(key: string) {
  for (const listener of listeners.get(key) ?? []) listener();
}

/** Small, plain data only: equal values are skipped so publishing from an
 * effect never loops. */
export function setPanelValue(key: string, value: unknown) {
  if (JSON.stringify(values.get(key)) === JSON.stringify(value)) return;
  values.set(key, value);
  emit(key);
}

export function clearPanelValue(key: string) {
  if (!values.has(key)) return;
  values.delete(key);
  emit(key);
}

/** Forgets every shared pick, e.g. on sign-out. */
export function clearAllPanelValues() {
  for (const key of [...values.keys()]) clearPanelValue(key);
}

export function usePanelValue<T>(key: string): T | undefined {
  return useSyncExternalStore(
    useCallback((listener) => subscribe(key, listener), [key]),
    () => values.get(key) as T | undefined,
    () => undefined,
  );
}

/** State shared with the panel under `key`; plain local state without one
 * (e.g. the reminders on Home, which have no panel of their own). */
export function useSharedState<T>(
  key: string | undefined,
  initial: T,
): [T, (value: T) => void] {
  const [local, setLocal] = useState(initial);
  const shared = usePanelValue<T>(key ?? "");
  const set = useCallback(
    (value: T) => (key ? setPanelValue(key, value) : setLocal(value)),
    [key],
  );
  return [key ? (shared ?? initial) : local, set];
}
