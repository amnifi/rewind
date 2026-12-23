import type { Metadata } from "next";
import { Suspense } from "react";
import { RemindersHomeSkeleton } from "@/components/reminders/reminders-home";
import { RemindersHomeData } from "@/components/reminders/reminders-home-data";

export const metadata: Metadata = { title: "Home" };

/** Home is reminders: category filter chips, then what's due and upcoming. */
export default function AppPage({ searchParams }: PageProps<"/app">) {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col px-4 pt-5 sm:px-6 sm:pt-8 lg:px-8">
      <Suspense fallback={<RemindersHomeSkeleton hero />}>
        <RemindersHomeData searchParams={searchParams} home />
      </Suspense>
    </div>
  );
}
