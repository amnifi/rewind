"use client";

import { useEffect, useSyncExternalStore } from "react";
import { listMyCategories } from "@/app/app/category-actions";
import type { Category } from "@/lib/category";

/**
 * The user's categories in the browser, loaded when a picker opens and kept
 * current by the picker's own edits, so every chip on the page shows a
 * rename or a new colour at once. Changes made elsewhere (the assistant,
 * another tab) come in with `refreshCategories` or the next picker opening.
 */
type Snapshot = {
  all: Category[] | null;
  /** Ids known to be deleted, so chips the server drew can drop them. */
  deleted: ReadonlySet<string>;
};

let snapshot: Snapshot = { all: null, deleted: new Set() };
/** Bumped by every change, so a load that started before one is dropped. */
let version = 0;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function setCategories(next: Category[]) {
  version += 1;
  const kept = new Set(next.map((c) => c.id));
  const deleted = new Set(snapshot.deleted);
  for (const c of snapshot.all ?? []) if (!kept.has(c.id)) deleted.add(c.id);
  for (const id of kept) deleted.delete(id);
  snapshot = { all: next, deleted };
  emit();
}

export function updateCategories(change: (current: Category[]) => Category[]) {
  setCategories(change(snapshot.all ?? []));
}

function load() {
  if (loading) return loading;
  const started = version;
  loading = listMyCategories()
    .then((next) => {
      // A picker edit landed meanwhile; this list may not have it.
      if (version === started) setCategories(next);
      else window.setTimeout(load, 0);
    })
    .catch(() => {})
    .finally(() => {
      loading = null;
    });
  return loading;
}

/** Reloads the categories if anything on the page shows them. */
export function refreshCategories() {
  if (snapshot.all !== null) void load();
}

function useSnapshot() {
  return useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => null,
  );
}

/**
 * Every category, or null until loaded. `fetch` loads them fresh on mount,
 * showing what's cached meanwhile.
 */
export function useAllCategories(fetch = false) {
  const current = useSnapshot();
  useEffect(() => {
    if (fetch) void load();
  }, [fetch]);
  return current?.all ?? null;
}

/**
 * An item's categories as the store knows them now: renamed, recoloured,
 * and without deleted ones. Ones the store hasn't seen yet show as given.
 */
export function useResolvedCategories(value: Category[]) {
  const current = useSnapshot();
  if (!current?.all) return value;
  const byId = new Map(current.all.map((c) => [c.id, c]));
  return value.flatMap((c) =>
    current.deleted.has(c.id) ? [] : [byId.get(c.id) ?? c],
  );
}
