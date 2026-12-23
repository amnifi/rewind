import type { Metadata } from "next";
import { Suspense } from "react";
import { CycleHomeSkeleton } from "@/components/cycles/cycle-home";
import { CycleHomeData } from "@/components/cycles/cycle-home-data";

export const metadata: Metadata = { title: "Cycle" };

/** Cycle home: ring, status, today's daily log, upcoming estimates, sharing and settings. */
export default function CyclePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<CycleHomeSkeleton />}>
      <CycleHomeData searchParams={searchParams} />
    </Suspense>
  );
}
