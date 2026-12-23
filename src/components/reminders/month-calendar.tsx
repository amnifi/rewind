"use client";

import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfWeek,
} from "date-fns";
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Illustration } from "@/components/brand/illustrations";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { DateFormat } from "@/lib/date-format";
import type { ReminderRow } from "@/lib/reminders";
import { cn } from "@/lib/utils";

const WEEK = { weekStartsOn: 1 } as const;

/** "2026-11" for the month `date` is in. */
export function monthKey(date: Date) {
  return format(date, "yyyy-MM");
}

/** The first day of a "2026-11" month, in this browser's zone. */
function monthStart(month: string) {
  const [year, number] = month.split("-").map(Number);
  return new Date(year, number - 1, 1);
}

const dayKey = (date: Date) => format(date, "yyyy-MM-dd");

/** The colour a time's dot takes: its own, its category's, or the section's. */
function dotColor(row: ReminderRow) {
  return row.avatarColor ?? row.categories[0]?.color ?? null;
}

/**
 * The Reminders calendar: a month of days, each with a dot per reminder or
 * review that falls on it, and the picked day's cards underneath. Months
 * change through `onMonth`, which loads that month's times.
 */
export function MonthCalendar({
  month,
  rows,
  now,
  f,
  loading,
  day,
  onDay,
  onMonth,
  onNew,
  renderCard,
}: {
  /** "2026-11". */
  month: string;
  /** Every time in and around the month, open and completed. */
  rows: ReminderRow[];
  now: Date | null;
  f: DateFormat;
  loading: boolean;
  /** The picked day, "2026-11-22" (`?day=`), or null for the default. */
  day: string | null;
  onDay: (day: string | null) => void;
  onMonth: (month: string) => void;
  onNew: () => void;
  renderCard: (row: ReminderRow, overdue: boolean) => ReactNode;
}) {
  const first = monthStart(month);
  if (now === null) return <MonthCalendarSkeleton />;

  const byDay = new Map<string, ReminderRow[]>();
  for (const row of rows) {
    if (!row.dueAt) continue;
    const key = dayKey(new Date(row.dueAt));
    byDay.set(key, [...(byDay.get(key) ?? []), row]);
  }
  const days: Date[] = [];
  for (
    let day = startOfWeek(first, WEEK);
    day <= endOfWeek(endOfMonth(first), WEEK);
    day = addDays(day, 1)
  ) {
    days.push(day);
  }
  const selected =
    day && isSameMonth(new Date(`${day}T00:00`), first)
      ? new Date(`${day}T00:00`)
      : isSameMonth(now, first)
        ? now
        : first;
  const items = byDay.get(dayKey(selected)) ?? [];
  const isOverdue = (row: ReminderRow) =>
    row.completedAt === null && row.dueAt !== null && new Date(row.dueAt) < now;

  function go(next: Date) {
    onMonth(monthKey(next));
  }

  return (
    <div className="flex flex-col gap-6">
      <section
        aria-label={format(first, "MMMM yyyy")}
        aria-busy={loading}
        className={cn(
          "rounded-3xl border bg-card p-3 transition-opacity sm:p-5",
          loading && "opacity-60",
        )}
      >
        <header className="mb-3 flex items-center gap-1">
          <h2 className="mr-auto pl-1 text-lg font-extrabold tracking-tight tabular-nums">
            {format(first, "MMMM yyyy")}
          </h2>
          {isSameMonth(now, first) ? null : (
            <Button
              type="button"
              variant="ghost"
              className="h-10 text-primary hover:text-primary"
              onClick={() => go(now)}
            >
              Today
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon-lg"
            aria-label="Previous month"
            onClick={() => go(addMonths(first, -1))}
          >
            <ChevronLeftIcon />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-lg"
            aria-label="Next month"
            onClick={() => go(addMonths(first, 1))}
          >
            <ChevronRightIcon />
          </Button>
        </header>
        <div className="grid grid-cols-7 gap-1">
          {days.slice(0, 7).map((day) => (
            <span
              key={day.getDay()}
              aria-hidden="true"
              className="pb-1 text-center text-[0.6875rem] font-bold text-muted-foreground uppercase"
            >
              {format(day, "EEEEE")}
              <span className="max-sm:hidden">
                {format(day, "EEE").slice(1)}
              </span>
            </span>
          ))}
          {days.map((day) => {
            const list = byDay.get(dayKey(day)) ?? [];
            const open = list.filter((row) => row.completedAt === null);
            const late = open.some(isOverdue);
            const inMonth = isSameMonth(day, first);
            const active = isSameDay(day, selected);
            const today = isSameDay(day, now);
            return (
              <button
                key={dayKey(day)}
                type="button"
                aria-pressed={active}
                aria-label={`${format(day, f.longDay)}, ${list.length} ${list.length === 1 ? "item" : "items"}`}
                onClick={() => {
                  if (inMonth) onDay(dayKey(day));
                  else go(day);
                }}
                className={cn(
                  "pressable flex min-h-12 flex-col items-center gap-1 rounded-xl border border-transparent pt-1.5 pb-1 text-sm font-bold tabular-nums outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/40 sm:min-h-18",
                  !inMonth && "text-muted-foreground/60",
                  active &&
                    "border-primary/30 bg-primary/10 hover:bg-primary/10",
                )}
              >
                <span
                  className={cn(
                    "grid size-7 place-items-center rounded-full",
                    today && "bg-primary text-primary-foreground",
                    active && !today && "text-primary",
                  )}
                >
                  {format(day, "d")}
                </span>
                {list.length > 0 ? (
                  <span className="flex items-center gap-0.5">
                    {list.slice(0, 3).map((row) => {
                      const color = dotColor(row);
                      return (
                        <span
                          key={row.id}
                          aria-hidden="true"
                          className={cn(
                            "size-1.5 rounded-full",
                            row.completedAt
                              ? "bg-muted-foreground/40"
                              : late && isOverdue(row)
                                ? "bg-destructive"
                                : !color && "bg-hue",
                          )}
                          style={
                            color && !row.completedAt && !isOverdue(row)
                              ? { backgroundColor: color }
                              : undefined
                          }
                        />
                      );
                    })}
                    {list.length > 3 ? (
                      <span className="text-[0.5625rem] leading-none text-muted-foreground">
                        +{list.length - 3}
                      </span>
                    ) : null}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </section>

      <section aria-label={format(selected, f.longDay)} aria-busy={loading}>
        <output className="sr-only">
          {`${items.length} ${items.length === 1 ? "item" : "items"} on ${format(selected, f.longDay)}`}
        </output>
        <header className="mb-3 flex items-center gap-2">
          <h2 className="text-base font-extrabold tracking-tight tabular-nums">
            {isSameDay(selected, now) ? "Today" : format(selected, f.longDay)}
          </h2>
          <span className="rounded-full bg-muted px-2 py-0.5 text-[0.6875rem] font-bold text-muted-foreground tabular-nums">
            {items.length}
          </span>
        </header>
        {items.length > 0 ? (
          <div className="flex flex-col divide-y divide-foreground/7 overflow-hidden rounded-3xl bg-muted">
            {items.map((row) => (
              <div key={row.id} className="min-w-0">
                {renderCard(row, isOverdue(row))}
              </div>
            ))}
          </div>
        ) : (
          <div className="flex animate-rise flex-col items-center gap-2 rounded-3xl border border-dashed px-6 py-8 text-center">
            <Illustration kind="done" />
            <p className="text-base font-extrabold tracking-tight">
              Nothing planned
            </p>
            <p className="max-w-xs text-sm text-balance text-muted-foreground">
              Reminders and reviews due this day will appear here.
            </p>
            <Button type="button" variant="outline" size="lg" onClick={onNew}>
              <PlusIcon data-icon="inline-start" />
              New revision
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}

/** The calendar while it loads, shaped like a month. */
export function MonthCalendarSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <div className="rounded-3xl border p-3 sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <Skeleton className="h-6 w-36" />
          <Skeleton className="h-10 w-24 rounded-full" />
        </div>
        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: 35 }, (_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: fixed placeholders.
            <Skeleton key={i} className="h-12 rounded-xl sm:h-18" />
          ))}
        </div>
      </div>
      <Skeleton className="h-40 rounded-2xl" />
    </div>
  );
}
