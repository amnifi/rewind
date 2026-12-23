import { listCycleShares } from "@/lib/cycle-shares";
import { getCycleOverview } from "@/lib/cycles";
import { CycleHome } from "./cycle-home";
import { type CycleSearchParams, resolveCyclePage } from "./cycle-page-access";

type SearchParams = Promise<CycleSearchParams>;

/** Loads the resolved owner's Cycle overview (plus sharing lists for the owner) behind `<Suspense>`. */
export async function CycleHomeData({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const { userId, home, viewer } = await resolveCyclePage("/app/cycle", params);

  if (viewer.role === "owner") {
    const [overview, shares] = await Promise.all([
      getCycleOverview(viewer.ownerId),
      listCycleShares(userId),
    ]);
    return (
      <CycleHome
        overview={overview}
        viewer={viewer}
        shares={shares}
        sharedWithMe={home.sharedWithMe}
      />
    );
  }

  const overview = await getCycleOverview(viewer.ownerId);
  return (
    <CycleHome
      overview={overview}
      viewer={viewer}
      shares={[]}
      sharedWithMe={[]}
    />
  );
}
