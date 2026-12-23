import { getCycleOverview, listPeriods } from "@/lib/cycles";
import { CycleHistory } from "./cycle-history";
import { type CycleSearchParams, resolveCyclePage } from "./cycle-page-access";

type SearchParams = Promise<CycleSearchParams>;

/** Loads cycle history entries, averages and logged periods behind `<Suspense>`. */
export async function CycleHistoryData({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const { viewer } = await resolveCyclePage("/app/cycle/history", params);

  const [overview, periods] = await Promise.all([
    getCycleOverview(viewer.ownerId),
    listPeriods(viewer.ownerId, { limit: 100 }),
  ]);

  return <CycleHistory overview={overview} periods={periods} viewer={viewer} />;
}
