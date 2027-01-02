import type { IsoDate, IsoMonth } from "@/lib/cycle-types";
import {
  cycleToday,
  getCycleMonth,
  listPeriods,
  logsBetween,
} from "@/lib/cycles";
import { CycleCalendar } from "./cycle-calendar";
import { type CycleSearchParams, resolveCyclePage } from "./cycle-page-access";

type SearchParams = Promise<CycleSearchParams>;

function resolveMonth(
  value: string | string[] | undefined,
  today: IsoDate,
): IsoMonth {
  if (typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value)) {
    return value;
  }
  return today.slice(0, 7);
}

function monthBounds(month: IsoMonth): { from: IsoDate; to: IsoDate } {
  const [year, num] = month.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, num, 0)).getUTCDate();
  return {
    from: `${month}-01`,
    to: `${month}-${String(lastDay).padStart(2, "0")}`,
  };
}

/** Loads one month of Cycle calendar states, daily logs and periods behind `<Suspense>`. */
export async function CycleCalendarData({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const { viewer } = await resolveCyclePage("/app/cycle/calendar", params, {
    preserveMonth: true,
  });

  const today = await cycleToday(viewer.ownerId);
  const checkIn =
    viewer.role === "owner" && typeof params.checkin === "string"
      ? params.checkin
      : undefined;
  const month = resolveMonth(checkIn ? undefined : params.month, today);
  const { from, to } = monthBounds(month);

  const [monthData, logs, periods] = await Promise.all([
    getCycleMonth(viewer.ownerId, month),
    logsBetween(viewer.ownerId, from, to),
    listPeriods(viewer.ownerId, { limit: 60 }),
  ]);

  return (
    <CycleCalendar
      key={checkIn}
      openToday={Boolean(checkIn)}
      monthData={monthData}
      logs={logs}
      periods={periods}
      today={today}
      viewer={viewer}
    />
  );
}
