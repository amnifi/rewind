"use client";

import type { CyclePhase } from "@/lib/cycle-types";
import { cn } from "@/lib/utils";
import { PHASE_LABELS } from "./cycle-format";

const CENTER = 120;
const RADIUS = 100;
const STROKE = 22;

function polarToCartesian(angleDeg: number, radius = RADIUS) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: CENTER + radius * Math.cos(rad),
    y: CENTER + radius * Math.sin(rad),
  };
}

/** Clockwise SVG arc path from `startDeg` to `endDeg` (12 o'clock = -90). */
function arcPath(startDeg: number, endDeg: number, radius = RADIUS) {
  const sweep = endDeg - startDeg;
  if (sweep <= 0.5) return "";
  const clampedSweep = Math.min(sweep, 359.5);
  const start = polarToCartesian(startDeg, radius);
  const end = polarToCartesian(startDeg + clampedSweep, radius);
  const largeArc = clampedSweep > 180 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius} ${radius} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

/**
 * Circular phase ring for Cycle Home. Draws proportional arcs for period,
 * follicular, fertile, ovulation and luteal phases from CSS tokens only, with
 * a marker on today's cycle day and a full accessible description.
 */
export function CycleRing({
  cycleDay,
  phase,
  cycleLength,
  periodLength,
  lutealLength,
  isLate = false,
  periodDay = null,
  className,
}: {
  cycleDay: number | null;
  phase: CyclePhase | null;
  cycleLength: number;
  periodLength: number;
  lutealLength: number;
  isLate?: boolean;
  /** Day of a period still going: the centre reads "Period day N · Ongoing"
   * and the logged days draw solid over the expected (soft) period. */
  periodDay?: number | null;
  className?: string;
}) {
  const totalDays = Math.max(15, Math.round(cycleLength));
  const periodEnd = Math.min(
    totalDays - 2,
    Math.max(1, Math.round(periodLength)),
  );
  const ovulationDay = Math.max(
    periodEnd + 1,
    Math.min(totalDays, totalDays + 1 - Math.round(lutealLength)),
  );
  const fertileStart = Math.max(periodEnd + 1, ovulationDay - 5);
  const fertileEnd = Math.min(totalDays, ovulationDay + 1);

  const degPerDay = 360 / totalDays;
  const gap = 3.5;

  const spanToAngles = (startDay: number, endDay: number) => {
    const rawStart = -90 + (startDay - 1) * degPerDay;
    const rawEnd = -90 + endDay * degPerDay;
    const pad = Math.min(gap / 2, (rawEnd - rawStart) / 4);
    return [rawStart + pad, rawEnd - pad] as const;
  };

  const [periodA, periodB] = spanToAngles(1, periodEnd);
  const ongoing = periodDay !== null;
  const loggedEnd = ongoing ? Math.min(totalDays, Math.max(1, periodDay)) : 0;
  const [loggedA, loggedB] = ongoing ? spanToAngles(1, loggedEnd) : [0, 0];
  const hasFollicular = fertileStart > periodEnd + 1;
  const [follA, follB] = hasFollicular
    ? spanToAngles(periodEnd + 1, fertileStart - 1)
    : [0, 0];
  const [fertA, fertB] = spanToAngles(fertileStart, fertileEnd);
  const hasLuteal = fertileEnd < totalDays;
  const [lutA, lutB] = hasLuteal
    ? spanToAngles(fertileEnd + 1, totalDays)
    : [0, 0];

  const ovulationAngle = -90 + (ovulationDay - 0.5) * degPerDay;
  const ovulationPoint = polarToCartesian(ovulationAngle);

  const todayAngle =
    cycleDay === null
      ? null
      : isLate || cycleDay > totalDays
        ? -90
        : -90 + (cycleDay - 0.5) * degPerDay;
  const todayPoint = todayAngle !== null ? polarToCartesian(todayAngle) : null;

  const todayColor =
    phase === "period"
      ? "var(--cycle)"
      : phase === "fertile" || phase === "ovulation"
        ? "var(--tip)"
        : phase === "luteal"
          ? "var(--primary)"
          : "var(--foreground)";

  const phaseLabel = phase ? PHASE_LABELS[phase] : null;
  const ariaLabel =
    cycleDay !== null
      ? `Cycle ring: Day ${cycleDay} of ${totalDays}${phaseLabel ? `, ${phaseLabel} phase` : ""}${ongoing ? `, period day ${periodDay}, ongoing` : ""}${isLate ? ", period is late" : ""}. Period days 1 to ${periodEnd}, fertile window days ${fertileStart} to ${fertileEnd}, ovulation around day ${ovulationDay}.`
      : `Cycle ring preview: typical ${totalDays}-day cycle with ${periodEnd}-day period.`;

  const track = (d: string, stroke: string) =>
    d ? (
      <path
        d={d}
        fill="none"
        stroke={stroke}
        strokeWidth={STROKE}
        strokeLinecap="round"
      />
    ) : null;

  return (
    <div className={cn("flex flex-col items-center gap-4", className)}>
      <div className="relative flex size-60 shrink-0 items-center justify-center sm:size-64">
        <svg
          viewBox="0 0 240 240"
          role="img"
          aria-label={ariaLabel}
          className="size-full animate-fade overflow-visible"
        >
          {/* Quiet base ring, visible on the grouped fill */}
          <circle
            cx={CENTER}
            cy={CENTER}
            r={RADIUS}
            fill="none"
            stroke="color-mix(in oklab, var(--foreground) 6%, transparent)"
            strokeWidth={STROKE}
          />
          {hasFollicular
            ? track(
                arcPath(follA, follB),
                "color-mix(in oklab, var(--muted-foreground) 24%, transparent)",
              )
            : null}
          {hasLuteal
            ? track(
                arcPath(lutA, lutB),
                "color-mix(in oklab, var(--primary) 26%, transparent)",
              )
            : null}
          {track(
            arcPath(fertA, fertB),
            "color-mix(in oklab, var(--tip) 42%, transparent)",
          )}
          {/* Period: solid, or soft "expected" under the logged days while ongoing */}
          {track(
            arcPath(periodA, periodB),
            ongoing
              ? "color-mix(in oklab, var(--cycle) 30%, transparent)"
              : "var(--cycle)",
          )}
          {ongoing ? track(arcPath(loggedA, loggedB), "var(--cycle)") : null}

          {/* Ovulation day marker on the ring */}
          <circle
            cx={ovulationPoint.x}
            cy={ovulationPoint.y}
            r={4.5}
            fill="var(--background)"
            stroke="var(--tip)"
            strokeWidth={2.5}
          />

          {/* Today marker: a haloed knob */}
          {todayPoint ? (
            <g>
              {isLate ? (
                <circle
                  cx={todayPoint.x}
                  cy={todayPoint.y}
                  r={18}
                  fill="none"
                  stroke="var(--cycle)"
                  strokeWidth={1.75}
                  strokeDasharray="3 3"
                />
              ) : null}
              <circle
                cx={todayPoint.x}
                cy={todayPoint.y}
                r={14}
                fill="var(--background)"
                stroke="color-mix(in oklab, var(--foreground) 12%, transparent)"
                strokeWidth={1}
              />
              <circle
                cx={todayPoint.x}
                cy={todayPoint.y}
                r={7}
                fill={todayColor}
              />
            </g>
          ) : null}
        </svg>

        {/* Center readout */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-10 text-center"
        >
          <span className="text-sm font-semibold text-muted-foreground">
            {ongoing ? "Period day" : "Cycle day"}
          </span>
          <span className="num text-[4rem]/none font-extrabold tracking-tighter">
            {ongoing ? periodDay : (cycleDay ?? "—")}
          </span>
          {ongoing ? (
            <span className="hue-cycle mt-2 inline-flex h-6.5 items-center rounded-full bg-hue-soft px-2.5 text-xs font-bold text-hue">
              Ongoing
            </span>
          ) : phaseLabel ? (
            <span
              className={cn(
                "mt-2 inline-flex h-6.5 items-center rounded-full px-2.5 text-xs font-bold",
                phase === "period" && "hue-cycle bg-hue-soft text-hue",
                (phase === "fertile" || phase === "ovulation") &&
                  "bg-tip/15 text-tip",
                phase === "luteal" && "bg-secondary text-secondary-foreground",
                phase === "follicular" &&
                  "bg-foreground/7 text-muted-foreground",
              )}
            >
              {phaseLabel}
            </span>
          ) : null}
        </div>
      </div>

      {/* Compact phase key so colour is paired with text labels */}
      <ul
        aria-label="Cycle phases"
        className="flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1 text-xs font-semibold text-muted-foreground"
      >
        <li className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="hue-cycle size-2.5 rounded-[3px] bg-hue"
          />
          Period
        </li>
        {ongoing ? (
          <li className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="size-2.5 rounded-[3px] bg-cycle/30"
            />
            Expected
          </li>
        ) : null}
        <li className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="size-2.5 rounded-[3px] bg-tip/45"
          />
          Fertile
        </li>
        <li className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="size-2.5 rounded-full border-2 border-tip bg-background"
          />
          Ovulation
        </li>
        <li className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="size-2.5 rounded-[3px] bg-primary/30"
          />
          Luteal
        </li>
      </ul>
    </div>
  );
}
