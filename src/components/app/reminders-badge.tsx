"use client";

import { endOfDay, format } from "date-fns";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { railBadgeClass } from "@/components/app/nav-config";
import { useNow } from "@/hooks/use-now";
import { cn } from "@/lib/utils";

/**
 * The Reminders count: open ones overdue or due before the end of today.
 * The server sends every time due within a day; "today" is the browser's,
 * so the count is made here. At midnight the times are fetched again, as
 * the new today reaches past what the server sent.
 */
/** The day the times were last fetched for, shared by the rail and tab
 * badges so a new day refreshes once. */
let fetchedDay: string | null = null;

export function RemindersBadge({
  times,
  className,
}: {
  /** ISO times of open reminders due soon, overdue ones included. */
  times: string[];
  className?: string;
}) {
  const now = useNow();
  const router = useRouter();
  const day = now ? format(now, "yyyy-MM-dd") : null;
  useEffect(() => {
    if (!day) return;
    if (fetchedDay !== null && fetchedDay !== day) router.refresh();
    fetchedDay = day;
  }, [day, router]);
  if (!now) return null;
  const end = endOfDay(now).getTime();
  const total = times.filter((time) => new Date(time).getTime() <= end).length;
  if (total === 0) return null;
  return (
    <span className={cn(railBadgeClass, className)}>
      <span className="sr-only">, </span>
      {total > 99 ? "99+" : total}
      <span className="sr-only"> due today or overdue</span>
    </span>
  );
}
