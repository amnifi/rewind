"use client";

import { useSyncExternalStore } from "react";
import {
  DATE_ORDER_STORAGE_KEY,
  type DateFormat,
  type DateOrder,
  DEFAULT_DATE_FORMAT,
  dateFormatOf,
  systemHour12,
  TIME_FORMAT_STORAGE_KEY,
  type TimeFormatPreference,
} from "@/lib/date-format";

// Writes in this tab announce themselves; other tabs arrive via "storage".
const CHANGE_EVENT = "dateformatchange";

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function timePreference(): TimeFormatPreference {
  const stored = read(TIME_FORMAT_STORAGE_KEY);
  return stored === "12h" || stored === "24h" ? stored : "system";
}

function dateOrder(): DateOrder {
  return read(DATE_ORDER_STORAGE_KEY) === "month" ? "month" : "day";
}

// One object per combination, so snapshots compare equal between renders.
const cache = new Map<string, DateFormat>();

function getSnapshot(): DateFormat {
  const time = timePreference();
  const hour12 = time === "system" ? systemHour12() : time === "12h";
  const order = dateOrder();
  const key = `${hour12}-${order}`;
  let value = cache.get(key);
  if (!value) {
    value = dateFormatOf(hour12, order);
    cache.set(key, value);
  }
  return value;
}

function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {}
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** The viewer's date and time patterns, stored in this browser. */
export function useDateFormat() {
  return useSyncExternalStore(
    subscribe,
    getSnapshot,
    () => DEFAULT_DATE_FORMAT,
  );
}

/** The stored choices, for the settings page. */
export function useDateFormatPreference() {
  const time = useSyncExternalStore(subscribe, timePreference, () => "system");
  const order = useSyncExternalStore(subscribe, dateOrder, () => "day");
  return {
    time: time as TimeFormatPreference,
    order: order as DateOrder,
    setTime: (next: TimeFormatPreference) =>
      write(TIME_FORMAT_STORAGE_KEY, next === "system" ? null : next),
    setOrder: (next: DateOrder) =>
      write(DATE_ORDER_STORAGE_KEY, next === "day" ? null : next),
  };
}

/** For requests: the hour cycle the user reads, from outside React. */
export function currentHour12() {
  return getSnapshot().hour12;
}
