"use client";

import { DropletIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";
import {
  removePeriodAction,
  restorePeriodAction,
} from "@/app/app/cycle/actions";
import { Button } from "@/components/ui/button";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { useDateFormat } from "@/components/use-date-format";
import type {
  CycleOverview,
  CyclePeriod,
  CycleViewer,
} from "@/lib/cycle-types";
import { cn } from "@/lib/utils";
import {
  dayUnit,
  formatIsoDate,
  formatIsoRange,
  periodLengthDays,
  pluralDays,
} from "./cycle-format";
import { CycleDisclaimer } from "./cycle-home";
import { CycleIllustration } from "./cycle-illustration";
import { PeriodSheet, type PeriodSheetState } from "./period-sheet";

const chartConfig = {
  periodLength: {
    label: "Period",
    color: "var(--cycle)",
  },
  restLength: {
    label: "Rest of cycle",
    color: "var(--chart-1)",
  },
} satisfies ChartConfig;

/**
 * Cycle history view: summary stats (average length, variation, average
 * period), cycle-length bar chart, past cycles table and editable/deletable
 * list of logged periods with undo toast.
 */
export function CycleHistory({
  overview,
  periods,
  viewer,
}: {
  overview: CycleOverview;
  periods: CyclePeriod[];
  viewer: CycleViewer;
}) {
  const f = useDateFormat();
  const [periodSheet, setPeriodSheet] = useState<PeriodSheetState | null>(null);
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(() => new Set());
  const [seenPeriods, setSeenPeriods] = useState(periods);

  const isOwner = viewer.role === "owner";
  const canEdit = viewer.canEdit;
  const actionOwnerId = isOwner ? undefined : viewer.ownerId;

  // Sync optimistic removals whenever fresh server periods arrive.
  if (periods !== seenPeriods) {
    setSeenPeriods(periods);
    if (hiddenIds.size > 0) setHiddenIds(new Set());
  }

  const visiblePeriods = useMemo(
    () => periods.filter((period) => !hiddenIds.has(period.id)),
    [periods, hiddenIds],
  );

  const stats = useMemo(() => {
    const history = overview.history;
    if (history.length === 0) {
      const endedDurations = visiblePeriods
        .filter(
          (p): p is CyclePeriod & { endDate: string } => p.endDate !== null,
        )
        .map((p) => periodLengthDays(p.startDate, p.endDate));
      const avgPeriod =
        endedDurations.length > 0
          ? Math.round(
              endedDurations.reduce((a, b) => a + b, 0) / endedDurations.length,
            )
          : overview.settings.periodLength;
      return {
        avgCycle: null as number | null,
        variation: null as number | null,
        minCycle: null as number | null,
        maxCycle: null as number | null,
        avgPeriod,
      };
    }

    const lengths = history.map((entry) => entry.length);
    const periodLengths = history.map((entry) => entry.periodLength);
    // Plain averages of the cycles listed; the prediction weights recent
    // cycles and follows trends, so its length isn't an average.
    // Cycles outside 15–60 days stay out of the average, as in predictions.
    const usable = lengths.filter((n) => n >= 15 && n <= 60);
    const averaged = usable.length > 0 ? usable : lengths;
    const avgCycle = Math.round(
      averaged.reduce((a, b) => a + b, 0) / averaged.length,
    );
    const avgPeriod = Math.round(
      periodLengths.reduce((a, b) => a + b, 0) / periodLengths.length,
    );
    const minCycle = Math.min(...lengths);
    const maxCycle = Math.max(...lengths);
    const variation =
      lengths.length >= 2 ? Math.ceil((maxCycle - minCycle) / 2) : null;

    return { avgCycle, variation, minCycle, maxCycle, avgPeriod };
  }, [overview, visiblePeriods]);

  const chartData = useMemo(() => {
    // Oldest left -> newest right for natural timeline reading.
    return [...overview.history].reverse().map((entry) => ({
      startDate: entry.startDate,
      label: formatIsoDate(entry.startDate, f, overview.today),
      totalLength: entry.length,
      periodLength: entry.periodLength,
      restLength: Math.max(0, entry.length - entry.periodLength),
    }));
  }, [overview.history, overview.today, f]);

  async function handleDeletePeriod(period: CyclePeriod) {
    if (!canEdit) return;
    const label = period.endDate
      ? formatIsoRange(period.startDate, period.endDate, f, overview.today)
      : `Started ${formatIsoDate(period.startDate, f, overview.today)}`;

    setHiddenIds((prev) => new Set(prev).add(period.id));

    try {
      const result = await removePeriodAction(period.id, actionOwnerId);
      if ("error" in result) {
        setHiddenIds((prev) => {
          const next = new Set(prev);
          next.delete(period.id);
          return next;
        });
        toast.error("Couldn't delete period", { description: result.error });
        return;
      }

      const removed = result.period;
      toast.undoable("Period deleted", {
        description: label,
        onUndo: async () => {
          try {
            const restored = await restorePeriodAction(removed, actionOwnerId);
            if ("error" in restored) {
              toast.error("Couldn't restore period", {
                description: restored.error,
              });
            }
          } catch {
            toast.error("Couldn't restore period");
          }
        },
      });
    } catch {
      setHiddenIds((prev) => {
        const next = new Set(prev);
        next.delete(period.id);
        return next;
      });
      toast.error("Couldn't delete period");
    }
  }

  if (visiblePeriods.length === 0 && overview.history.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <div className="flex animate-rise flex-col items-center gap-3 rounded-3xl bg-muted px-6 py-10 text-center">
          <CycleIllustration />
          <h2 className="text-xl font-extrabold tracking-tight">
            {isOwner
              ? "No cycle history yet"
              : `${viewer.owner.name} hasn't logged a period yet`}
          </h2>
          <p className="max-w-sm text-sm/relaxed text-muted-foreground">
            {isOwner
              ? "Once you log periods, your cycle lengths, averages and trends will show up here."
              : canEdit
                ? "Log a period to see cycle lengths, averages and trends here."
                : `When ${viewer.owner.name} logs periods, cycle lengths, averages and trends will show up here.`}
          </p>
          {canEdit ? (
            <Button
              type="button"
              size="lg"
              className="mt-2 h-12 px-6 md:h-11"
              onClick={() =>
                setPeriodSheet({
                  mode: "log",
                  defaultStartDate: overview.today,
                })
              }
            >
              <PlusIcon data-icon="inline-start" aria-hidden="true" />
              Log period
            </Button>
          ) : null}
        </div>

        <CycleDisclaimer isShared={!isOwner} />

        {canEdit ? (
          <PeriodSheet
            state={periodSheet}
            today={overview.today}
            ownerId={actionOwnerId}
            onOpenChange={(open) => {
              if (!open) setPeriodSheet(null);
            }}
          />
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Summary metrics */}
      <section
        aria-label="Cycle averages"
        className="grid grid-cols-3 gap-2 sm:gap-3"
      >
        <StatCard
          label="Average cycle"
          value={stats.avgCycle !== null ? String(stats.avgCycle) : "—"}
          unit={stats.avgCycle !== null ? dayUnit(stats.avgCycle) : undefined}
          detail={
            overview.history.length > 0
              ? `Across ${overview.history.length} ${overview.history.length === 1 ? "cycle" : "cycles"}`
              : `Typical setting: ${overview.settings.cycleLength} days`
          }
        />
        <StatCard
          label="Variation"
          value={stats.variation !== null ? `±${stats.variation}` : "—"}
          unit={stats.variation !== null ? dayUnit(stats.variation) : undefined}
          detail={
            stats.minCycle !== null &&
            stats.maxCycle !== null &&
            overview.history.length >= 2
              ? `${stats.minCycle}–${stats.maxCycle} days range`
              : "Log 2+ completed cycles"
          }
        />
        <StatCard
          label="Average period"
          value={String(stats.avgPeriod)}
          unit={dayUnit(stats.avgPeriod)}
          detail="Days per period"
        />
      </section>

      {/* Cycle length bar chart */}
      <section
        aria-labelledby="cycle-chart-heading"
        className="rounded-3xl bg-muted p-4 sm:p-5"
      >
        <header className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2
              id="cycle-chart-heading"
              className="text-[1.0625rem] font-bold tracking-tight"
            >
              Cycle lengths
            </h2>
            <p className="text-xs text-muted-foreground">
              Period days highlighted at the base of each cycle
            </p>
          </div>
          {stats.avgCycle !== null ? (
            <span className="num rounded-full bg-background px-2.5 py-0.5 text-xs font-bold text-muted-foreground">
              Avg {stats.avgCycle}d
            </span>
          ) : null}
        </header>

        {chartData.length > 0 ? (
          <div
            role="img"
            aria-label={`Bar chart of ${chartData.length} completed cycles, averaging ${stats.avgCycle ?? overview.settings.cycleLength} days.`}
          >
            <ChartContainer
              config={chartConfig}
              className="aspect-auto h-52 w-full"
            >
              <BarChart
                data={chartData}
                margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
              >
                <CartesianGrid vertical={false} strokeDasharray="3 3" />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                  fontSize={12}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  tickMargin={6}
                  fontSize={12}
                  domain={[0, (dataMax: number) => Math.max(dataMax + 4, 32)]}
                />
                {stats.avgCycle !== null ? (
                  <ReferenceLine
                    y={stats.avgCycle}
                    stroke="var(--muted-foreground)"
                    strokeDasharray="4 4"
                    strokeOpacity={0.7}
                  />
                ) : null}
                <ChartTooltip
                  cursor={{ fill: "var(--background)", opacity: 0.7 }}
                  content={
                    <ChartTooltipContent
                      labelFormatter={(value) => `Started ${String(value)}`}
                      formatter={(val, name) => (
                        <div className="flex flex-1 items-center justify-between gap-4">
                          <span className="text-muted-foreground">
                            {name === "periodLength"
                              ? "Period"
                              : "Rest of cycle"}
                          </span>
                          <span className="font-bold text-foreground tabular-nums">
                            {pluralDays(Number(val))}
                          </span>
                        </div>
                      )}
                    />
                  }
                />
                <Bar
                  dataKey="periodLength"
                  stackId="cycle"
                  fill="var(--cycle)"
                  radius={[0, 0, 9, 9]}
                  maxBarSize={32}
                />
                <Bar
                  dataKey="restLength"
                  stackId="cycle"
                  fill="var(--chart-1)"
                  fillOpacity={0.32}
                  radius={[9, 9, 0, 0]}
                  maxBarSize={32}
                />
              </BarChart>
            </ChartContainer>
            <ul
              aria-hidden="true"
              className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-muted-foreground"
            >
              <li className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-[3px] bg-cycle" />
                Period days
              </li>
              <li className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-[3px] bg-chart-1/32" />
                Rest of cycle
              </li>
            </ul>
          </div>
        ) : (
          <p className="rounded-2xl border border-dashed border-foreground/12 px-4 py-6 text-center text-sm text-muted-foreground">
            {canEdit
              ? "Log at least two periods to see your cycle length chart."
              : "Cycle length chart appears once at least two periods are logged."}
          </p>
        )}
      </section>

      {/* Past cycles list */}
      {overview.history.length > 0 ? (
        <section aria-labelledby="past-cycles-heading">
          <h2
            id="past-cycles-heading"
            className="mb-2 px-1 text-xl font-extrabold tracking-tight"
          >
            Past cycles
          </h2>
          <ul className="flex flex-col divide-y divide-foreground/7 overflow-hidden rounded-3xl bg-muted">
            {overview.history.map((entry) => {
              const periodPct = Math.min(
                100,
                Math.round(
                  (entry.periodLength / Math.max(1, entry.length)) * 100,
                ),
              );
              return (
                <li
                  key={entry.startDate}
                  className="flex min-h-15 items-center gap-3 px-4 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="num text-base font-semibold text-foreground">
                      Started{" "}
                      {formatIsoDate(entry.startDate, f, overview.today)}
                    </p>
                    <p className="num text-[0.8125rem] text-muted-foreground">
                      Period {pluralDays(entry.periodLength)}
                    </p>
                  </div>
                  <div
                    aria-hidden="true"
                    className="h-2 w-16 shrink-0 overflow-hidden rounded-full bg-foreground/8 sm:w-24"
                  >
                    <div
                      className="h-full rounded-full bg-cycle"
                      style={{ width: `${periodPct}%` }}
                    />
                  </div>
                  <span className="num min-w-16 shrink-0 text-right text-[0.9375rem] font-bold text-foreground">
                    {pluralDays(entry.length)}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {/* Logged periods with edit & delete (undo toast) */}
      <section aria-labelledby="logged-periods-heading">
        <div className="mb-2 flex items-center justify-between gap-3 px-1">
          <h2
            id="logged-periods-heading"
            className="text-xl font-extrabold tracking-tight"
          >
            Logged periods
          </h2>
          {canEdit ? (
            <Button
              type="button"
              variant="secondary"
              className="h-10 px-4"
              onClick={() =>
                setPeriodSheet({
                  mode: "log",
                  defaultStartDate: overview.today,
                })
              }
            >
              <PlusIcon data-icon="inline-start" aria-hidden="true" />
              Log period
            </Button>
          ) : null}
        </div>

        <ul className="flex flex-col divide-y divide-foreground/7 overflow-hidden rounded-3xl bg-muted">
          {visiblePeriods.map((period) => {
            const rangeText = period.endDate
              ? formatIsoRange(
                  period.startDate,
                  period.endDate,
                  f,
                  overview.today,
                )
              : `Started ${formatIsoDate(period.startDate, f, overview.today)}`;
            const durationText = period.endDate
              ? pluralDays(periodLengthDays(period.startDate, period.endDate))
              : "Ongoing";

            return (
              <li
                key={period.id}
                className="flex min-h-15 items-center gap-3 py-2.5 pr-2 pl-4"
              >
                <span
                  aria-hidden="true"
                  className="hue-cycle grid size-9 shrink-0 place-items-center rounded-xl bg-hue-soft text-hue [&_svg]:size-4.5 [&_svg]:fill-hue-soft"
                >
                  <DropletIcon />
                </span>

                <div className="min-w-0 flex-1">
                  <p className="num text-base font-semibold text-foreground">
                    {rangeText}
                  </p>
                  <p className="num text-[0.8125rem] text-muted-foreground">
                    {durationText}
                  </p>
                  {period.notes ? (
                    <p className="line-clamp-1 text-[0.8125rem] text-muted-foreground">
                      {period.notes}
                    </p>
                  ) : null}
                  {period.updatedBy ? (
                    <p className="text-xs text-muted-foreground">
                      Edited by {period.updatedBy.name}
                    </p>
                  ) : null}
                </div>

                {canEdit ? (
                  <div className="flex shrink-0 items-center">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Edit period ${rangeText}`}
                      title="Edit period"
                      className="size-10 text-muted-foreground hover:bg-foreground/6 hover:text-foreground"
                      onClick={() => setPeriodSheet({ mode: "edit", period })}
                    >
                      <PencilIcon aria-hidden="true" className="size-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete period ${rangeText}`}
                      title="Delete period"
                      className="size-10 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      onClick={() => void handleDeletePeriod(period)}
                    >
                      <Trash2Icon aria-hidden="true" className="size-4" />
                    </Button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>

      <CycleDisclaimer isShared={!isOwner} />

      {canEdit ? (
        <PeriodSheet
          state={periodSheet}
          today={overview.today}
          ownerId={actionOwnerId}
          onOpenChange={(open) => {
            if (!open) setPeriodSheet(null);
          }}
        />
      ) : null}
    </div>
  );
}

/**
 * One summary figure on the grouped fill: label, a big value (Geist Mono
 * unless `numeric` is off) with an optional small unit, and a muted detail.
 */
export function StatCard({
  label,
  value,
  unit,
  detail,
  numeric = true,
}: {
  label: string;
  value: string;
  unit?: string;
  detail: string;
  numeric?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col rounded-3xl bg-muted p-3 sm:p-4">
      <p className="truncate text-xs font-semibold text-muted-foreground">
        {label}
      </p>
      <p
        className={cn(
          "mt-1 text-[1.375rem]/tight font-extrabold tracking-tight text-foreground sm:text-2xl/tight",
          numeric && "num",
        )}
      >
        {value}
        {unit ? (
          <span className="text-[0.8125rem] font-semibold tracking-normal text-muted-foreground">
            {" "}
            {unit}
          </span>
        ) : null}
      </p>
      <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
        {detail}
      </p>
    </div>
  );
}

/** Skeleton matching the Cycle history layout while it streams in. */
export function CycleHistorySkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <Skeleton className="h-24 rounded-3xl" />
        <Skeleton className="h-24 rounded-3xl" />
        <Skeleton className="h-24 rounded-3xl" />
      </div>
      <Skeleton className="h-72 rounded-3xl" />
      <div className="flex flex-col gap-2">
        <Skeleton className="ml-1 h-6 w-36" />
        <Skeleton className="h-44 rounded-3xl" />
      </div>
    </div>
  );
}
