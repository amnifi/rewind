import type { Metadata } from "next";
import { Suspense } from "react";
import { RemindersHomeSkeleton } from "@/components/reminders/reminders-home";
import { RemindersHomeData } from "@/components/reminders/reminders-home-data";

export const metadata: Metadata = { title: "Revise" };

/** All reminders by when they're due, with `?category=` for one category. */
export default function RemindersPage({
  searchParams,
}: PageProps<"/app/reminders">) {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col px-4 pt-5 sm:px-6 sm:pt-8 lg:px-8">
      <Suspense fallback={<RemindersHomeSkeleton />}>
        <RemindersHomeData searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
