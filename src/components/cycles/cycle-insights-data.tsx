import { parseInsightsRange } from "@/lib/cycle-insights";
import { getCycleInsights } from "@/lib/cycles";
import { CycleInsightsView } from "./cycle-insights";
import { type CycleSearchParams, resolveCyclePage } from "./cycle-page-access";

/** Loads the selected person's insights for `?range=` behind `<Suspense>`. */
export async function CycleInsightsData({
  searchParams,
}: {
  searchParams: Promise<CycleSearchParams>;
}) {
  const params = await searchParams;
  const { viewer } = await resolveCyclePage("/app/cycle/insights", params);
  const insights = await getCycleInsights(
    viewer.ownerId,
    parseInsightsRange(params.range),
  );
  return <CycleInsightsView insights={insights} viewer={viewer} />;
}
