import type { CycleHome, IsoMonth } from "@/lib/cycle-types";
import { cycleHref, resolveOwnerParam } from "./cycle-format";

export type CyclePagePath =
  | "/app/cycle"
  | "/app/cycle/calendar"
  | "/app/cycle/history"
  | "/app/cycle/insights";

export type CycleSearchParams = Record<string, string | string[] | undefined>;

/** Where a Cycle page request goes: elsewhere, or on to whose cycle. */
export type CyclePageRoute =
  { redirect: string } | { ownerParam: string | null };

function validMonthParam(
  value: string | string[] | undefined,
): IsoMonth | null {
  if (typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value)) {
    return value;
  }
  return null;
}

/**
 * The pure part of opening a Cycle page. Cycle not available: back to /app.
 * Someone who doesn't track their own cycle and named no one else (or named
 * themselves): to the default shared cycle, keeping `?month=` when asked.
 * Otherwise on to the owner in `?owner=` (null for their own cycle), whose
 * access is checked next.
 */
export function routeCyclePage(
  path: CyclePagePath,
  home: CycleHome,
  userId: string,
  params: CycleSearchParams,
  opts?: { preserveMonth?: boolean },
): CyclePageRoute {
  if (!home.visible) return { redirect: "/app" };
  const ownerParam = resolveOwnerParam(params.owner);
  if (!home.ownTracking && (!ownerParam || ownerParam === userId)) {
    if (!home.defaultOwnerId) return { redirect: "/app" };
    const month = opts?.preserveMonth ? validMonthParam(params.month) : null;
    return {
      redirect: cycleHref(path, { ownerId: home.defaultOwnerId, month }),
    };
  }
  return { ownerParam };
}
