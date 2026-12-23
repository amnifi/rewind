import type { Metadata } from "next";
import { Suspense } from "react";
import { RemindersHomeSkeleton } from "@/components/reminders/reminders-home";
import { RemindersHomeData } from "@/components/reminders/reminders-home-data";

export const metadata: Metadata = { title: "Calendar" };

/**
 * Reminders and reviews on a month calendar: `?month=2026-11`, with
 * `?category=` for one category.
 */
export default function RemindersCalendarPage({
  searchParams,
}: PageProps<"/app/reminders/calendar">) {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col px-4 pt-5 sm:px-6 sm:pt-8 lg:px-8">
      <Suspense fallback={<RemindersHomeSkeleton calendar />}>
        <RemindersHomeData searchParams={searchParams} calendar />
      </Suspense>
    </div>
  );
}
