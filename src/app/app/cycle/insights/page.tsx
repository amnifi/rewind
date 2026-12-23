import type { Metadata } from "next";
import { Suspense } from "react";
import { CycleInsightsSkeleton } from "@/components/cycles/cycle-insights";
import { CycleInsightsData } from "@/components/cycles/cycle-insights-data";

export const metadata: Metadata = { title: "Cycle insights" };

/** Cycle, symptom, mood and flow patterns over `?range=3|6|12|all` cycles. */
export default function CycleInsightsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<CycleInsightsSkeleton />}>
      <CycleInsightsData searchParams={searchParams} />
    </Suspense>
  );
}
