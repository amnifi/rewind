import type { Metadata } from "next";
import { Suspense } from "react";
import { CycleHistorySkeleton } from "@/components/cycles/cycle-history";
import { CycleHistoryData } from "@/components/cycles/cycle-history-data";

export const metadata: Metadata = { title: "Cycle history" };

/** Past cycles, length trend chart, averages and editable period history. */
export default function CycleHistoryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<CycleHistorySkeleton />}>
      <CycleHistoryData searchParams={searchParams} />
    </Suspense>
  );
}
