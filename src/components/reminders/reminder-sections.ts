import { addDays, endOfDay } from "date-fns";
import type { ReminderRow } from "@/lib/reminders";

export type ReminderSection = {
  id: string;
  label: string;
  items: ReminderRow[];
};

/**
 * Overdue, Today, Tomorrow, the rest of the week, Later and No date, by the
 * viewer's own clock.
 */
export function sectionsOf(open: ReminderRow[], now: Date): ReminderSection[] {
  const today = endOfDay(now);
  const tomorrow = endOfDay(addDays(now, 1));
  const week = endOfDay(addDays(now, 7));
  const overdue = {
    id: "overdue",
    label: "Overdue",
    items: [] as ReminderRow[],
  };
  const todays = { id: "today", label: "Today", items: [] as ReminderRow[] };
  const tomorrows = {
    id: "tomorrow",
    label: "Tomorrow",
    items: [] as ReminderRow[],
  };
  const weeks = {
    id: "week",
    label: "Next 7 days",
    items: [] as ReminderRow[],
  };
  const later = { id: "later", label: "Later", items: [] as ReminderRow[] };
  const someday = {
    id: "someday",
    label: "No date",
    items: [] as ReminderRow[],
  };
  for (const row of open) {
    const due = row.dueAt ? new Date(row.dueAt) : null;
    if (!due) someday.items.push(row);
    else if (due < now) overdue.items.push(row);
    else if (due <= today) todays.items.push(row);
    else if (due <= tomorrow) tomorrows.items.push(row);
    else if (due <= week) weeks.items.push(row);
    else later.items.push(row);
  }
  return [overdue, todays, tomorrows, weeks, later, someday].filter(
    (section) => section.items.length > 0,
  );
}
