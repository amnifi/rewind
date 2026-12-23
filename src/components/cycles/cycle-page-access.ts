import { notFound, redirect } from "next/navigation";
import { getCycleHome, resolveCycleViewer } from "@/lib/cycle-shares";
import type { CycleHome, CycleViewer, SharedCycle } from "@/lib/cycle-types";
import { getCurrentUser } from "@/lib/session";
import {
  type CyclePagePath,
  type CycleSearchParams,
  routeCyclePage,
} from "./cycle-page-route";

export type { CyclePagePath, CycleSearchParams };

/**
 * Checks Cycle visibility and resolves the active viewer for a Cycle page.
 * Redirects to `/app` when Cycle isn't available to the user, redirects to
 * `?owner=<defaultOwnerId>` (keeping `?month=` on the calendar) when the user
 * doesn't track their own cycle and no shared owner was given, and 404s when
 * the requested owner isn't accessible.
 */
export async function resolveCyclePage(
  path: CyclePagePath,
  params: CycleSearchParams,
  opts?: { preserveMonth?: boolean },
): Promise<{
  userId: string;
  home: CycleHome;
  viewer: CycleViewer;
  activeShare: SharedCycle | null;
}> {
  const user = await getCurrentUser();
  const home = await getCycleHome(user.id);
  const route = routeCyclePage(path, home, user.id, params, opts);
  if ("redirect" in route) redirect(route.redirect);
  const { ownerParam } = route;

  const viewer = await resolveCycleViewer(user.id, ownerParam);
  if (!viewer) notFound();

  const activeShare =
    viewer.role === "owner"
      ? null
      : (home.sharedWithMe.find((entry) => entry.owner.id === viewer.ownerId) ??
        null);

  return { userId: user.id, home, viewer, activeShare };
}
