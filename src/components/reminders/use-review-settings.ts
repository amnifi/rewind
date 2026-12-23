"use client";

import { useEffect, useSyncExternalStore } from "react";
import { loadReminderSettings } from "@/app/app/reminders/actions";
import { useSession } from "@/lib/auth-client";
import { DEFAULT_REVIEW_DAYS, REVIEW_PRESETS } from "@/lib/reminder-repeat";
import type { ReminderSettings } from "@/lib/reminder-settings";

const FALLBACK: ReminderSettings = {
  reviewDays: DEFAULT_REVIEW_DAYS,
  reviewFromDone: true,
  reviewSets: REVIEW_PRESETS,
};

type Owned = ReminderSettings & { userId: string };

// Kept in memory only and keyed by account: another account signing in on
// this tab never sees them, and sign-out drops them.
let current: Owned | null = null;
let loadingFor: string | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function publish(next: Owned | null) {
  current = next;
  for (const listener of listeners) listener();
}

/** Shares settings just saved (or loaded) with every open picker. */
export function setReviewSettings(next: Owned) {
  publish(next);
}

/** Forgets them, on sign-out. */
export function forgetReviewSettings() {
  loadingFor = null;
  publish(null);
}

/**
 * The signed-in user's revision defaults: the app's until theirs arrive,
 * loaded once per account per page load.
 */
export function useReviewSettings(): ReminderSettings {
  const userId = useSession().data?.user.id ?? null;
  const owned = useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
  useEffect(() => {
    if (!userId || owned?.userId === userId || loadingFor === userId) return;
    loadingFor = userId;
    loadReminderSettings()
      .then((loaded) => {
        if (loadingFor === loaded.userId) publish(loaded);
      })
      .catch(() => {})
      .finally(() => {
        if (loadingFor === userId) loadingFor = null;
      });
  }, [userId, owned]);
  return owned && owned.userId === userId ? owned : FALLBACK;
}
