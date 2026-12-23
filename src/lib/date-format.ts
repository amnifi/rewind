import { format } from "date-fns";

/** "12h" shows 5:30 pm, "24h" shows 17:30; "system" follows the browser. */
export type TimeFormatPreference = "12h" | "24h" | "system";

/** "day" shows 12 Nov, "month" shows Nov 12. */
export type DateOrder = "day" | "month";

export const TIME_FORMAT_STORAGE_KEY = "time-format";
export const DATE_ORDER_STORAGE_KEY = "date-order";

/** date-fns patterns for the viewer's chosen formats. */
export type DateFormat = {
  hour12: boolean;
  /** "17:30" or "5:30 pm". */
  time: string;
  /** "12 Nov" or "Nov 12". */
  dayMonth: string;
  /** "12 Nov 2026" or "Nov 12, 2026". */
  dayMonthYear: string;
  /** "Thursday 12 November" or "Thursday, November 12". */
  longDay: string;
  /** "Thursday 12 Nov 2026" or "Thursday, Nov 12, 2026". */
  longDayYear: string;
};

export function dateFormatOf(hour12: boolean, order: DateOrder): DateFormat {
  const day = order === "day";
  return {
    hour12,
    time: hour12 ? "h:mm aaa" : "HH:mm",
    dayMonth: day ? "d MMM" : "MMM d",
    dayMonthYear: day ? "d MMM yyyy" : "MMM d, yyyy",
    longDay: day ? "EEEE d MMMM" : "EEEE, MMMM d",
    longDayYear: day ? "EEEE d MMM yyyy" : "EEEE, MMM d, yyyy",
  };
}

/**
 * "Tue, 27 Oct 2026, 14:05" in the viewer's order and hour cycle: what
 * `@now` writes. Browser only, called when picked.
 */
export function nowText(pattern: DateFormat, at = new Date()) {
  return format(at, `EEE, ${pattern.dayMonthYear}, ${pattern.time}`);
}

/** What the server renders before the browser's choice is known. */
export const DEFAULT_DATE_FORMAT = dateFormatOf(false, "day");

/** Whether this browser's locale writes times with am/pm. */
export function systemHour12() {
  const cycle = new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
  }).resolvedOptions().hourCycle;
  return cycle === "h11" || cycle === "h12";
}
