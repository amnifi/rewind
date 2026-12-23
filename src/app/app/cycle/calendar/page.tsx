import type { Metadata } from "next";
import { Suspense } from "react";
import { CycleCalendarSkeleton } from "@/components/cycles/cycle-calendar";
import { CycleCalendarData } from "@/components/cycles/cycle-calendar-data";

export const metadata: Metadata = { title: "Cycle calendar" };

/** Cycle month calendar with `?month=YYYY-MM` paging and per-day logging sheet. */
export default function CycleCalendarPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<CycleCalendarSkeleton />}>
      <CycleCalendarData searchParams={searchParams} />
    </Suspense>
  );
}
