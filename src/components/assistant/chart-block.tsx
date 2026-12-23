"use client";

import { ChartColumnIcon } from "lucide-react";
import { useId } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  XAxis,
  YAxis,
} from "recharts";
import type { CustomRendererProps } from "streamdown";
import {
  type ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";

/** The JSON a ```chart fence holds; the assistant prompt documents it. */
type ChartSpec = {
  type: "bar" | "line" | "area" | "pie";
  title?: string;
  description?: string;
  x: string;
  series: { key: string; label: string }[];
  data: Record<string, string | number>[];
  stacked: boolean;
};

const TYPES = ["bar", "line", "area", "pie"] as const;
const MAX_SERIES = 5;

/** The theme's five chart colours, in turn. */
const color = (index: number) => `var(--chart-${(index % 5) + 1})`;

function text(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

/** Reads a chart fence, filling in the axis and series it leaves out. */
function parseSpec(code: string): ChartSpec | null {
  let raw: unknown;
  try {
    raw = JSON.parse(code);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== "object") return null;
  const spec = raw as Record<string, unknown>;
  if (!Array.isArray(spec.data) || spec.data.length === 0) return null;
  const data = spec.data.filter(
    (row): row is Record<string, string | number> =>
      !!row && typeof row === "object",
  );
  if (data.length === 0) return null;
  const keys = Object.keys(data[0]);
  const x =
    text(spec.x) ??
    keys.find((key) => typeof data[0][key] === "string") ??
    keys[0];
  const listed = Array.isArray(spec.series)
    ? spec.series.flatMap((item) => {
        if (typeof item === "string") return [{ key: item, label: item }];
        if (!item || typeof item !== "object") return [];
        const key = text((item as Record<string, unknown>).key);
        if (!key) return [];
        return [
          { key, label: text((item as { label?: unknown }).label) ?? key },
        ];
      })
    : [];
  const series = (
    listed.length
      ? listed
      : keys
          .filter((key) => key !== x && typeof data[0][key] === "number")
          .map((key) => ({ key, label: key }))
  ).slice(0, MAX_SERIES);
  if (series.length === 0) return null;
  const type = TYPES.find((name) => name === spec.type) ?? "bar";
  return {
    type,
    title: text(spec.title),
    description: text(spec.description),
    x,
    series,
    data,
    stacked: spec.stacked === true,
  };
}

function Plot({ spec }: { spec: ChartSpec }) {
  const { type, x, series, data, stacked } = spec;

  if (type === "pie") {
    const [value] = series;
    const config: ChartConfig = Object.fromEntries(
      data.map((row) => [String(row[x]), { label: String(row[x]) }]),
    );
    return (
      <ChartContainer config={config} className="aspect-auto h-64 w-full">
        <PieChart accessibilityLayer>
          <ChartTooltip
            content={<ChartTooltipContent nameKey={x} hideLabel />}
          />
          <Pie
            data={data}
            dataKey={value.key}
            nameKey={x}
            innerRadius="45%"
            strokeWidth={2}
          >
            {data.map((row, index) => (
              <Cell key={String(row[x])} fill={color(index)} />
            ))}
          </Pie>
          <ChartLegend
            content={<ChartLegendContent nameKey={x} className="flex-wrap" />}
          />
        </PieChart>
      </ChartContainer>
    );
  }

  const config: ChartConfig = Object.fromEntries(
    series.map((item) => [item.key, { label: item.label }]),
  );
  const axes = (
    <>
      <CartesianGrid vertical={false} />
      <XAxis dataKey={x} tickLine={false} axisLine={false} tickMargin={8} />
      <YAxis width={40} tickLine={false} axisLine={false} />
      <ChartTooltip content={<ChartTooltipContent />} />
      {series.length > 1 ? (
        <ChartLegend content={<ChartLegendContent className="flex-wrap" />} />
      ) : null}
    </>
  );
  const stackId = stacked ? "stack" : undefined;

  return (
    <ChartContainer config={config} className="aspect-auto h-56 w-full">
      {type === "line" ? (
        <LineChart accessibilityLayer data={data}>
          {axes}
          {series.map((item, index) => (
            <Line
              key={item.key}
              dataKey={item.key}
              name={item.label}
              stroke={color(index)}
              strokeWidth={2}
              dot={false}
              type="monotone"
            />
          ))}
        </LineChart>
      ) : type === "area" ? (
        <AreaChart accessibilityLayer data={data}>
          {axes}
          {series.map((item, index) => (
            <Area
              key={item.key}
              dataKey={item.key}
              name={item.label}
              stroke={color(index)}
              fill={color(index)}
              fillOpacity={0.2}
              strokeWidth={2}
              stackId={stackId}
              type="monotone"
            />
          ))}
        </AreaChart>
      ) : (
        <BarChart accessibilityLayer data={data}>
          {axes}
          {series.map((item, index) => (
            <Bar
              key={item.key}
              dataKey={item.key}
              name={item.label}
              fill={color(index)}
              radius={4}
              stackId={stackId}
            />
          ))}
        </BarChart>
      )}
    </ChartContainer>
  );
}

/** Draws a ```chart fence from a reply; anything it can't read stays code. */
export function ChartBlock({ code, isIncomplete }: CustomRendererProps) {
  const summaryId = useId();
  if (isIncomplete) {
    return (
      <div className="flex flex-col gap-3 rounded-3xl bg-muted p-4">
        <span className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
          <ChartColumnIcon
            className="size-4 text-assistant"
            aria-hidden="true"
          />
          Drawing chart…
        </span>
        <Skeleton className="h-48 w-full rounded-xl bg-foreground/8" />
      </div>
    );
  }
  const spec = parseSpec(code);
  if (!spec) {
    return (
      <pre className="overflow-x-auto rounded-3xl bg-muted p-4 text-xs">
        {code}
      </pre>
    );
  }
  const kind = `${spec.type[0].toUpperCase()}${spec.type.slice(1)} chart`;
  const names = (
    spec.type === "pie" ? spec.series.slice(0, 1) : spec.series
  ).map((item) => item.label);
  const points = spec.data.length;
  const name = spec.title ?? kind;
  const summary = `${spec.title ? `${spec.title}. ` : ""}${kind} of ${names.join(", ")}, with ${points} ${points === 1 ? "point" : "points"}.`;
  return (
    <figure className="flex animate-fade flex-col gap-3 rounded-3xl bg-muted p-4">
      {spec.title || spec.description ? (
        <figcaption className="flex flex-col gap-0.5">
          {spec.title ? (
            <span className="text-sm font-bold">{spec.title}</span>
          ) : null}
          {spec.description ? (
            <span className="text-xs text-muted-foreground">
              {spec.description}
            </span>
          ) : null}
        </figcaption>
      ) : null}
      <div role="img" aria-label={name} aria-describedby={summaryId}>
        <Plot spec={spec} />
      </div>
      <p id={summaryId} className="sr-only">
        {summary}
      </p>
    </figure>
  );
}
