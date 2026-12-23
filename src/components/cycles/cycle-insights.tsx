"use client";

import { motion } from "motion/react";
import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import { useDateFormat } from "@/components/use-date-format";
import {
  type CycleInsights,
  type CycleInsightsRange,
  type CycleViewer,
  INSIGHTS_RANGES,
  type InsightPhase,
  MOODS,
  type Mood,
  SYMPTOMS,
} from "@/lib/cycle-types";
import { cn } from "@/lib/utils";
import {
  cycleHref,
  dayUnit,
  FLOW_LABELS,
  formatIsoDate,
  MOOD_LABELS,
  pluralDays,
  SYMPTOM_LABELS,
} from "./cycle-format";
import { StatCard } from "./cycle-history";
import { CycleDisclaimer } from "./cycle-home";
import { CycleIllustration } from "./cycle-illustration";

/** Trends need this many finished cycles; day-log charts this many days. */
const MIN_CYCLES = 2;
const MIN_DAYS = 5;
/** The usual adult cycle range, shaded on the length chart. */
const TYPICAL_MIN = 21;
const TYPICAL_MAX = 35;

const PHASE_NAMES: Record<InsightPhase, string> = {
  period: "Period",
  follicular: "Follicular",
  ovulation: "Ovulation",
  luteal: "Luteal",
};

const RANGE_LABELS: Record<string, string> = {
  "3": "3 cycles",
  "6": "6 cycles",
  "12": "12 cycles",
  all: "All",
};

const REGULARITY_LABELS = {
  regular: "Regular",
  somewhat_irregular: "Somewhat irregular",
  irregular: "Irregular",
} as const;

/** Mood colours: chart tokens plus `--tip` and muted ink for the 7 moods. */
const MOOD_COLORS: Record<Mood, string> = {
  happy: "var(--chart-3)",
  calm: "var(--chart-2)",
  energetic: "var(--chart-4)",
  sensitive: "var(--chart-1)",
  sad: "var(--muted-foreground)",
  anxious: "var(--tip)",
  irritable: "var(--chart-5)",
};

const FLOW_TICKS = [
  "",
  FLOW_LABELS.spotting,
  FLOW_LABELS.light,
  FLOW_LABELS.medium,
  FLOW_LABELS.heavy,
];

const lengthConfig = {
  usable: { label: "Cycle length", color: "var(--chart-1)" },
  odd: { label: "Left out of averages", color: "var(--chart-1)" },
} satisfies ChartConfig;

const periodConfig = {
  periodLength: { label: "Period", color: "var(--cycle)" },
} satisfies ChartConfig;

const flowConfig = {
  average: { label: "Average flow", color: "var(--cycle)" },
} satisfies ChartConfig;

const percent = (part: number, whole: number) =>
  whole > 0 ? Math.round((part / whole) * 100) : 0;

/**
 * Cycle Insights: summary cards, cycle and period length trends, symptoms
 * (overall and by phase), mood by phase and flow by period day, for whoever
 * the person picker has selected. Read-only for everyone.
 */
export function CycleInsightsView({
  insights,
  viewer,
}: {
  insights: CycleInsights;
  viewer: CycleViewer;
}) {
  const f = useDateFormat();
  const isOwner = viewer.role === "owner";
  const ownerId = isOwner ? null : viewer.ownerId;
  const { summary, cycles } = insights;

  if (insights.from === null && insights.loggedDays === 0) {
    return (
      <div className="flex flex-col gap-6">
        <div className="flex animate-rise flex-col items-center gap-3 rounded-3xl bg-muted px-6 py-10 text-center">
          <CycleIllustration />
          <h2 className="text-xl font-extrabold tracking-tight">
            {isOwner
              ? "No insights yet"
              : `${viewer.owner.name} hasn't logged a period yet`}
          </h2>
          <p className="max-w-sm text-sm/relaxed text-muted-foreground">
            {isOwner
              ? "Log periods and how your days feel, and patterns in your cycle, symptoms and mood will show up here."
              : `When ${viewer.owner.name} logs periods and days, patterns in their cycle will show up here.`}
          </p>
        </div>
        <CycleDisclaimer isShared={!isOwner} />
      </div>
    );
  }

  const rangeText = insights.from
    ? `Since ${formatIsoDate(insights.from, f, insights.today)}`
    : "Everything logged";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <RangePicker active={insights.range} ownerId={ownerId} />
        <h2 className="px-1 text-[0.9375rem] font-medium text-muted-foreground sm:order-first">
          <span className="sr-only">Insights · </span>
          <span className="num">{rangeText}</span>
        </h2>
      </div>

      <section
        aria-label="Cycle summary"
        className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5"
      >
        <StatCard
          label="Cycles tracked"
          value={String(summary.cyclesTracked)}
          detail={
            summary.cyclesTracked === 1 ? "Finished cycle" : "Finished cycles"
          }
        />
        <StatCard
          label="Avg cycle"
          value={
            summary.averageCycle !== null ? String(summary.averageCycle) : "—"
          }
          unit={
            summary.averageCycle !== null
              ? dayUnit(summary.averageCycle)
              : undefined
          }
          detail={
            summary.minCycle !== null && summary.maxCycle !== null
              ? `${summary.minCycle}–${summary.maxCycle} days`
              : "Log 2+ periods"
          }
        />
        <StatCard
          label="Avg period"
          value={
            summary.averagePeriod !== null ? String(summary.averagePeriod) : "—"
          }
          unit={
            summary.averagePeriod !== null
              ? dayUnit(summary.averagePeriod)
              : undefined
          }
          detail="Days per period"
        />
        <StatCard
          label="Regularity"
          value={
            summary.regularity
              ? REGULARITY_LABELS[summary.regularity.level]
              : "—"
          }
          numeric={false}
          detail={
            summary.regularity
              ? `±${pluralDays(Math.ceil(summary.regularity.spread / 2))}`
              : "Need 3 cycles"
          }
        />
        <StatCard
          label="Predictions"
          value={
            summary.predictions
              ? `${summary.predictions.hits} of ${summary.predictions.total}`
              : "—"
          }
          detail={
            summary.predictions ? "Within 2 days" : "Need 2 cycles to check"
          }
        />
      </section>

      <div className="grid gap-3 md:grid-cols-2">
        <InsightCard
          title="Cycle length"
          subtitle="Days per cycle · dashed line is the average"
        >
          {cycles.length >= MIN_CYCLES ? (
            <CycleLengthChart insights={insights} />
          ) : (
            <NotEnough>Log a few more periods to see this.</NotEnough>
          )}
        </InsightCard>

        <InsightCard
          title="Period length"
          subtitle="Days of bleeding per cycle"
        >
          {cycles.length >= MIN_CYCLES ? (
            <PeriodLengthChart insights={insights} />
          ) : (
            <NotEnough>Log a few more periods to see this.</NotEnough>
          )}
        </InsightCard>

        <InsightCard
          title="Top symptoms"
          subtitle={`Share of ${pluralDays(insights.symptoms.days)} with a symptom logged`}
        >
          {insights.symptoms.days >= MIN_DAYS ? (
            <TopSymptoms insights={insights} />
          ) : (
            <NotEnough>Log symptoms on a few more days to see this.</NotEnough>
          )}
        </InsightCard>

        <InsightCard
          title="Symptoms by phase"
          subtitle="How often each symptom shows up in each phase"
        >
          {insights.symptomsByPhase.reduce((n, row) => n + row.days, 0) >=
          MIN_DAYS ? (
            <SymptomHeatmap insights={insights} />
          ) : (
            <NotEnough>Log symptoms on a few more days to see this.</NotEnough>
          )}
        </InsightCard>

        <InsightCard title="Mood by phase" subtitle="Days with a mood logged">
          {insights.moodByPhase.reduce((n, row) => n + row.days, 0) >=
          MIN_DAYS ? (
            <MoodByPhase insights={insights} />
          ) : (
            <NotEnough>Log your mood on a few more days to see this.</NotEnough>
          )}
        </InsightCard>

        <InsightCard
          title="Flow by period day"
          subtitle="Average flow on each day of a period"
        >
          {insights.flowByDay.length > 0 ? (
            <FlowChart insights={insights} />
          ) : (
            <NotEnough>Log flow on period days to see this.</NotEnough>
          )}
        </InsightCard>
      </div>

      <p className="px-1 text-xs/relaxed text-muted-foreground">
        Insights are patterns in what was logged, not medical findings. For very
        irregular cycles or worrying symptoms, talk to a clinician.
      </p>
      <CycleDisclaimer isShared={!isOwner} />
    </div>
  );
}

function RangePicker({
  active,
  ownerId,
}: {
  active: CycleInsightsRange;
  ownerId: string | null;
}) {
  return (
    <nav
      aria-label="Insights range"
      className="grid grid-cols-4 rounded-full bg-muted p-1 sm:w-fit sm:min-w-sm"
    >
      {INSIGHTS_RANGES.map((range) => {
        const key = String(range);
        const selected = range === active;
        return (
          <Link
            key={key}
            href={cycleHref("/app/cycle/insights", {
              ownerId,
              range: range === 6 ? null : key,
            })}
            scroll={false}
            aria-current={selected ? "page" : undefined}
            className={cn(
              "relative flex h-10 min-w-0 items-center justify-center rounded-full px-2 text-[0.8125rem] whitespace-nowrap outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/40 md:h-8 md:px-3",
              selected
                ? "font-bold text-foreground"
                : "font-semibold text-muted-foreground hover:text-foreground",
            )}
          >
            {selected ? (
              <motion.span
                layoutId="cycle-insights-range"
                aria-hidden="true"
                transition={{ type: "spring", duration: 0.3, bounce: 0.15 }}
                className="absolute inset-0 rounded-full bg-background shadow-[0_1px_4px_rgb(0_0_0/0.12)] dark:bg-foreground/14 dark:shadow-none"
              />
            ) : null}
            <span className="relative">{RANGE_LABELS[key]}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function InsightCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex min-w-0 flex-col gap-3 rounded-3xl bg-muted p-4 sm:p-5">
      <header>
        <h3 className="text-[1.0625rem] font-bold tracking-tight">{title}</h3>
        <p className="text-xs text-muted-foreground">{subtitle}</p>
      </header>
      {children}
    </section>
  );
}

function NotEnough({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-40 place-items-center rounded-2xl border border-dashed border-foreground/12 px-4 text-center text-sm text-muted-foreground">
      {children}
    </div>
  );
}

function CycleLengthChart({ insights }: { insights: CycleInsights }) {
  const f = useDateFormat();
  const data = insights.cycles.map((cycle) => ({
    label: formatIsoDate(cycle.startDate, f, insights.today),
    usable: cycle.included ? cycle.length : null,
    odd: cycle.included ? null : cycle.length,
  }));
  const lengths = insights.cycles.map((c) => c.length);
  const low = Math.min(15, ...lengths.map((n) => n - 2));
  const high = Math.max(40, ...lengths.map((n) => n + 2));
  const average = insights.summary.averageCycle;
  const odd = insights.cycles.filter((c) => !c.included).length;

  return (
    <div
      role="img"
      aria-label={`Line chart of ${data.length} cycle lengths${average !== null ? `, averaging ${average} days` : ""}${odd ? `; ${odd} left out of the average` : ""}.`}
    >
      <ChartContainer config={lengthConfig} className="aspect-auto h-48 w-full">
        <LineChart
          data={data}
          margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
        >
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <ReferenceArea
            y1={TYPICAL_MIN}
            y2={TYPICAL_MAX}
            fill="var(--chart-1)"
            fillOpacity={0.07}
            stroke="none"
          />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            minTickGap={12}
          />
          <YAxis
            domain={[low, high]}
            allowDecimals={false}
            tickLine={false}
            axisLine={false}
            width={44}
          />
          {average !== null ? (
            <ReferenceLine
              y={average}
              stroke="var(--cycle)"
              strokeDasharray="4 4"
            />
          ) : null}
          <ChartTooltip content={<ChartTooltipContent />} />
          <Line
            dataKey="usable"
            type="monotone"
            stroke="var(--color-usable)"
            strokeWidth={2}
            connectNulls
            dot={{ r: 3.5, fill: "var(--color-usable)" }}
            isAnimationActive={false}
          />
          <Line
            dataKey="odd"
            stroke="none"
            dot={{
              r: 4,
              fill: "var(--muted)",
              stroke: "var(--color-odd)",
              strokeWidth: 2,
            }}
            isAnimationActive={false}
          />
        </LineChart>
      </ChartContainer>
      <ChartKey
        items={[
          { label: "Cycle", swatch: "bg-chart-1" },
          {
            label: `Typical ${TYPICAL_MIN}–${TYPICAL_MAX} days`,
            swatch: "bg-chart-1/15",
          },
          ...(odd
            ? [
                {
                  label: "Left out of averages",
                  swatch: "rounded-full border-2 border-chart-1 bg-muted",
                },
              ]
            : []),
        ]}
      />
    </div>
  );
}

function PeriodLengthChart({ insights }: { insights: CycleInsights }) {
  const f = useDateFormat();
  const data = insights.cycles.map((cycle) => ({
    label: formatIsoDate(cycle.startDate, f, insights.today),
    periodLength: cycle.periodLength,
  }));
  return (
    <div
      role="img"
      aria-label={`Bar chart of period lengths for ${data.length} cycles${insights.summary.averagePeriod !== null ? `, averaging ${insights.summary.averagePeriod} days` : ""}.`}
    >
      <ChartContainer config={periodConfig} className="aspect-auto h-48 w-full">
        <BarChart
          data={data}
          margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
        >
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            minTickGap={12}
          />
          <YAxis
            allowDecimals={false}
            tickLine={false}
            axisLine={false}
            width={44}
          />
          <ChartTooltip content={<ChartTooltipContent />} />
          <Bar
            dataKey="periodLength"
            fill="var(--color-periodLength)"
            radius={[6, 6, 0, 0]}
            maxBarSize={36}
          />
        </BarChart>
      </ChartContainer>
    </div>
  );
}

function TopSymptoms({ insights }: { insights: CycleInsights }) {
  const { days, items } = insights.symptoms;
  return (
    <ul className="flex flex-col gap-2">
      {items.slice(0, 6).map((item) => {
        const share = percent(item.days, days);
        return (
          <li
            key={item.symptom}
            className="grid grid-cols-[6.5rem_1fr_2.75rem] items-center gap-2.5 text-sm"
            title={`${item.days} of ${days} days`}
          >
            <span className="truncate font-semibold">
              {SYMPTOM_LABELS[item.symptom]}
            </span>
            <span className="h-2.5 overflow-hidden rounded-full bg-foreground/8">
              <span
                className="block h-full rounded-full bg-chart-1"
                style={{ width: `${share}%` }}
              />
            </span>
            <span className="num text-right text-[0.8125rem] font-bold">
              {share}%
              <span className="sr-only">
                {" "}
                ({item.days} of {days} days)
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function SymptomHeatmap({ insights }: { insights: CycleInsights }) {
  const shown = insights.symptoms.items.slice(0, 6).map((i) => i.symptom);
  const rows = shown.length
    ? shown
    : SYMPTOMS.filter((s) =>
        insights.symptomsByPhase.some((row) => row.counts[s] > 0),
      );
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-72 border-separate border-spacing-1 text-xs">
        <thead>
          <tr>
            <th className="w-24" />
            {insights.symptomsByPhase.map((row) => (
              <th
                key={row.phase}
                scope="col"
                className="pb-1 font-bold text-muted-foreground"
              >
                {PHASE_NAMES[row.phase]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((symptom) => (
            <tr key={symptom}>
              <th
                scope="row"
                className="truncate pr-1 text-left text-[0.8125rem] font-semibold"
              >
                {SYMPTOM_LABELS[symptom]}
              </th>
              {insights.symptomsByPhase.map((row) => {
                const share = percent(row.counts[symptom], row.days);
                return (
                  <td
                    key={row.phase}
                    title={`${SYMPTOM_LABELS[symptom]} in ${PHASE_NAMES[row.phase]}: ${row.counts[symptom]} of ${row.days} days`}
                    className="num h-8 rounded-lg text-center font-bold"
                    style={{
                      background: `color-mix(in oklab, var(--cycle) ${row.days ? 6 + Math.round(share * 0.54) : 0}%, transparent)`,
                    }}
                  >
                    {row.days ? `${share}%` : "–"}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MoodByPhase({ insights }: { insights: CycleInsights }) {
  const used = MOODS.filter((mood) =>
    insights.moodByPhase.some((row) => row.counts[mood] > 0),
  );
  return (
    <div className="flex flex-col gap-2.5">
      {insights.moodByPhase.map((row) => {
        const top = used.reduce<Mood | null>(
          (best, mood) =>
            row.counts[mood] > (best ? row.counts[best] : 0) ? mood : best,
          null,
        );
        return (
          <div key={row.phase} className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="font-bold">{PHASE_NAMES[row.phase]}</span>
              <span className="font-medium text-muted-foreground tabular-nums">
                {top
                  ? `Mostly ${MOOD_LABELS[top].toLowerCase()} · ${percent(row.counts[top], row.days)}%`
                  : "No mood logged"}
              </span>
            </div>
            <div className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-foreground/8">
              {used.map((mood) =>
                row.counts[mood] > 0 ? (
                  <span
                    key={mood}
                    title={`${MOOD_LABELS[mood]}: ${row.counts[mood]} of ${row.days} days`}
                    className="h-full"
                    style={{
                      width: `${(row.counts[mood] / row.days) * 100}%`,
                      background: MOOD_COLORS[mood],
                    }}
                  >
                    <span className="sr-only">
                      {MOOD_LABELS[mood]} {percent(row.counts[mood], row.days)}%
                    </span>
                  </span>
                ) : null,
              )}
            </div>
          </div>
        );
      })}
      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-semibold text-muted-foreground">
        {used.map((mood) => (
          <span key={mood} className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="size-2.5 rounded-sm"
              style={{ background: MOOD_COLORS[mood] }}
            />
            {MOOD_LABELS[mood]}
          </span>
        ))}
      </div>
    </div>
  );
}

function FlowChart({ insights }: { insights: CycleInsights }) {
  const data = insights.flowByDay.map((row) => ({
    label: `Day ${row.day}`,
    average: row.average,
  }));
  return (
    <div
      role="img"
      aria-label={`Average flow by period day: ${insights.flowByDay.map((r) => `day ${r.day} ${r.average}`).join(", ")} (1 spotting to 4 heavy).`}
    >
      <ChartContainer config={flowConfig} className="aspect-auto h-48 w-full">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tickMargin={8}
          />
          <YAxis
            domain={[0, 4]}
            ticks={[1, 2, 3, 4]}
            tickFormatter={(value: number) => FLOW_TICKS[value] ?? ""}
            tickLine={false}
            axisLine={false}
            width={64}
          />
          <ChartTooltip content={<ChartTooltipContent />} />
          <Bar
            dataKey="average"
            fill="var(--color-average)"
            radius={[6, 6, 0, 0]}
            maxBarSize={36}
          />
        </BarChart>
      </ChartContainer>
    </div>
  );
}

function ChartKey({ items }: { items: { label: string; swatch: string }[] }) {
  return (
    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-semibold text-muted-foreground">
      {items.map((item) => (
        <span key={item.label} className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={cn("size-2.5 rounded-sm", item.swatch)}
          />
          {item.label}
        </span>
      ))}
    </div>
  );
}

/** Skeleton matching the Insights layout while it streams in. */
export function CycleInsightsSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-12 w-full rounded-full sm:w-96 md:h-10" />
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5">
        {["a", "b", "c", "d", "e"].map((key) => (
          <Skeleton key={key} className="h-24 rounded-3xl" />
        ))}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {["a", "b", "c", "d", "e", "f"].map((key) => (
          <Skeleton key={key} className="h-64 rounded-3xl" />
        ))}
      </div>
    </div>
  );
}
