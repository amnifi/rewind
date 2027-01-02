"use client";

import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  startOfWeek,
} from "date-fns";
import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  DropletIcon,
  PencilIcon,
  PlusIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import {
  addPeriodAction,
  editPeriodAction,
  endPeriodAction,
} from "@/app/app/cycle/actions";
import { InlineError } from "@/components/app/inline-error";
import { SidePanel } from "@/components/app/side-panel";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { useDateFormat } from "@/components/use-date-format";
import type {
  CycleCalendarDay,
  CycleDayLog,
  CycleMonth,
  CyclePeriod,
  CycleViewer,
  FlowLevel,
  IsoDate,
  IsoMonth,
} from "@/lib/cycle-types";
import { cn } from "@/lib/utils";
import {
  cycleHref,
  diffIsoDays,
  FLOW_LABELS,
  FLOW_STRENGTH,
  formatIsoDate,
  formatLongIsoDate,
  parseIsoMonth,
  periodLengthDays,
  pluralDays,
  toIsoDate,
  toIsoMonth,
} from "./cycle-format";
import { CycleDisclaimer } from "./cycle-home";
import { DayLogEditor } from "./day-log-editor";
import { PeriodSheet, type PeriodSheetState } from "./period-sheet";

const WEEK = { weekStartsOn: 1 } as const;

/** Cell background tint strength for logged period flow levels. */
function periodFlowTint(flow: FlowLevel | null): string {
  switch (flow) {
    case "heavy":
      return "bg-cycle/28 hover:bg-cycle/34";
    case "medium":
      return "bg-cycle/20 hover:bg-cycle/26";
    case "light":
      return "bg-cycle/13 hover:bg-cycle/18";
    case "spotting":
      return "bg-cycle/8 hover:bg-cycle/13";
    default:
      return "bg-cycle/12 hover:bg-cycle/17";
  }
}

function dayAriaLabel(
  date: Date,
  iso: IsoDate,
  info: CycleCalendarDay | undefined,
  longDayPattern: string,
): string {
  const parts = [format(date, longDayPattern)];
  if (!info) return parts[0];
  if (info.isToday) parts.push("today");
  if (info.isPeriod) {
    parts.push(
      info.flow
        ? `logged period, ${FLOW_LABELS[info.flow].toLowerCase()} flow`
        : "logged period",
    );
  } else if (info.isPredictedPeriod) {
    parts.push("predicted period");
  } else if (info.isPossibleStart) {
    parts.push("period could start");
  }
  if (info.isOvulation) parts.push("estimated ovulation");
  else if (info.isFertile) parts.push("estimated fertile window");
  if (info.hasLog) parts.push("has daily log");
  return `${parts.join(", ")} (${iso})`;
}

/**
 * Month calendar for the Cycle section. Mirrors `MonthCalendar` with Monday-
 * first weeks, `?month=YYYY-MM` paging, colour-plus-shape day marks, a legend
 * and a per-day sheet with the shared `DayLogEditor` plus quick period actions.
 */
export function CycleCalendar({
  openToday = false,
  monthData,
  logs,
  periods,
  today,
  viewer,
}: {
  openToday?: boolean;
  monthData: CycleMonth;
  logs: CycleDayLog[];
  periods: CyclePeriod[];
  today: IsoDate;
  viewer: CycleViewer;
}) {
  const router = useRouter();
  const f = useDateFormat();
  const [navigating, startNavigating] = useTransition();
  const [selectedIso, setSelectedIso] = useState<IsoDate | null>(
    openToday ? today : null,
  );
  const [periodSheet, setPeriodSheet] = useState<PeriodSheetState | null>(null);
  const [quickPending, setQuickPending] = useState<"start" | "end" | null>(
    null,
  );
  const [quickError, setQuickError] = useState<string | null>(null);

  const isOwner = viewer.role === "owner";
  const canEdit = viewer.canEdit;
  const actionOwnerId = isOwner ? undefined : viewer.ownerId;

  // Local map of day logs so edits reflect immediately on the calendar and sheet.
  const [logsByDate, setLogsByDate] = useState<Map<IsoDate, CycleDayLog>>(
    () => new Map(logs.map((log) => [log.date, log])),
  );

  useEffect(() => {
    setLogsByDate(new Map(logs.map((log) => [log.date, log])));
  }, [logs]);

  const first = parseIsoMonth(monthData.month);
  const todayMonth: IsoMonth = today.slice(0, 7);

  const dayMap = useMemo(() => {
    const map = new Map<IsoDate, CycleCalendarDay>();
    for (const day of monthData.days) {
      map.set(day.date, day);
    }
    return map;
  }, [monthData.days]);

  const gridDays = useMemo(() => {
    const list: Date[] = [];
    for (
      let cursor = startOfWeek(first, WEEK);
      cursor <= endOfWeek(endOfMonth(first), WEEK);
      cursor = addDays(cursor, 1)
    ) {
      list.push(cursor);
    }
    return list;
  }, [first]);

  function goToMonth(nextMonth: IsoMonth) {
    setSelectedIso(null);
    startNavigating(() => {
      const target = cycleHref("/app/cycle/calendar", {
        ownerId: isOwner ? null : viewer.ownerId,
        month: nextMonth === todayMonth ? null : nextMonth,
      });
      router.push(target, { scroll: false });
    });
  }

  const selectedDay = selectedIso ? (dayMap.get(selectedIso) ?? null) : null;
  const selectedLog = selectedIso
    ? (logsByDate.get(selectedIso) ?? null)
    : null;
  const isSelectedFuture = selectedIso !== null && selectedIso > today;

  // Find whether the selected day falls inside an existing period. A period
  // still going covers every day from its start up to today.
  const coveringPeriod = useMemo(() => {
    if (!selectedIso) return null;
    return (
      periods.find((p) => {
        if (p.startDate > selectedIso) return false;
        if (p.endDate !== null) return selectedIso <= p.endDate;
        return selectedIso <= today || Boolean(selectedDay?.isPeriod);
      }) ?? null
    );
  }, [periods, selectedIso, selectedDay, today]);

  // "End period here" only for an ongoing period, on a day from its first
  // day up to today.
  const periodToEnd = useMemo(() => {
    if (!selectedIso || selectedIso > today) return null;
    return (
      periods.find((p) => p.endDate === null && p.startDate <= selectedIso) ??
      null
    );
  }, [periods, selectedIso, today]);
  const selectedPeriodDay =
    selectedIso && coveringPeriod
      ? diffIsoDays(coveringPeriod.startDate, selectedIso) + 1
      : null;

  async function handleStartPeriodHere() {
    if (!canEdit || !selectedIso || quickPending) return;
    setQuickError(null);
    setQuickPending("start");
    try {
      const result = await addPeriodAction(
        { startDate: selectedIso },
        actionOwnerId,
      );
      if ("error" in result) {
        setQuickError(result.error);
        return;
      }
      toast.success("Period started");
    } catch {
      setQuickError("Couldn't start period here. Try again.");
    } finally {
      setQuickPending(null);
    }
  }

  async function handleEndPeriodHere() {
    if (!canEdit || !selectedIso || !periodToEnd || quickPending) return;
    setQuickError(null);
    setQuickPending("end");
    const ended = periodToEnd;
    const endDay = selectedIso;
    try {
      const result = await endPeriodAction(ended.id, endDay, actionOwnerId);
      if ("error" in result) {
        setQuickError(result.error);
        return;
      }
      toast.undoable(
        `Period ended ${endDay === today ? "today" : formatIsoDate(endDay, f, today)}`,
        {
          description: pluralDays(periodLengthDays(ended.startDate, endDay)),
          onUndo: async () => {
            try {
              const reopened = await editPeriodAction(
                ended.id,
                { endDate: null },
                actionOwnerId,
              );
              if ("error" in reopened) {
                toast.error("Couldn't undo", { description: reopened.error });
              }
            } catch {
              toast.error("Couldn't undo");
            }
          },
        },
      );
    } catch {
      setQuickError("Couldn't end period here. Try again.");
    } finally {
      setQuickPending(null);
    }
  }

  function handleDayLogSaved(saved: CycleDayLog | null) {
    if (!selectedIso) return;
    setLogsByDate((prev) => {
      const next = new Map(prev);
      if (saved) next.set(selectedIso, saved);
      else next.delete(selectedIso);
      return next;
    });
  }

  const sheetEyebrow =
    [
      selectedDay?.isToday ? "Today" : null,
      selectedPeriodDay !== null ? `Period day ${selectedPeriodDay}` : null,
    ]
      .filter(Boolean)
      .join(" · ") || "Cycle day";

  return (
    <div className="flex flex-col gap-6">
      <section
        aria-label={format(first, "MMMM yyyy")}
        aria-busy={navigating}
        className={cn(
          "hue-cycle transition-opacity",
          navigating && "opacity-60",
        )}
      >
        <header className="mb-3 flex items-center gap-2">
          <h2 className="mr-auto pl-1 text-xl font-extrabold tracking-tight">
            {format(first, "MMMM")}{" "}
            <span className="num">{format(first, "yyyy")}</span>
          </h2>
          {monthData.month !== todayMonth ? (
            <Button
              type="button"
              variant="secondary"
              className="h-10 px-4"
              onClick={() => goToMonth(todayMonth)}
            >
              Today
            </Button>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-10 bg-muted hover:bg-foreground/8"
            aria-label="Previous month"
            onClick={() => goToMonth(toIsoMonth(addMonths(first, -1)))}
          >
            <ChevronLeftIcon aria-hidden="true" className="size-4.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-10 bg-muted hover:bg-foreground/8"
            aria-label="Next month"
            onClick={() => goToMonth(toIsoMonth(addMonths(first, 1)))}
          >
            <ChevronRightIcon aria-hidden="true" className="size-4.5" />
          </Button>
        </header>

        {/* Weekday header */}
        <div className="grid grid-cols-7 gap-x-1 gap-y-1 sm:gap-x-1.5 sm:gap-y-1.5">
          {gridDays.slice(0, 7).map((day) => (
            <span
              key={day.getDay()}
              aria-hidden="true"
              className="pb-1 text-center text-xs font-semibold text-muted-foreground"
            >
              {format(day, "EEEEE")}
              <span className="max-sm:hidden">
                {format(day, "EEE").slice(1)}
              </span>
            </span>
          ))}

          {/* Calendar day cells */}
          {gridDays.map((date) => {
            const iso = toIsoDate(date);
            const inMonth = isSameMonth(date, first);
            const info = inMonth ? dayMap.get(iso) : undefined;
            const localLog = inMonth ? logsByDate.get(iso) : undefined;
            const effectiveFlow = localLog
              ? localLog.flow
              : (info?.flow ?? null);
            const effectiveHasLog =
              localLog !== undefined ? true : Boolean(info?.hasLog);
            const selected = selectedIso === iso;

            const isPeriod = Boolean(info?.isPeriod);
            const isPredicted = Boolean(info?.isPredictedPeriod && !isPeriod);
            const isPossible = Boolean(
              info?.isPossibleStart && !isPeriod && !isPredicted,
            );
            const isOvulation = Boolean(info?.isOvulation);
            const isFertile = Boolean(
              info?.isFertile && !isOvulation && !isPeriod && !isPredicted,
            );
            const isToday = Boolean(info?.isToday);

            const flowStrength =
              isPeriod && effectiveFlow ? FLOW_STRENGTH[effectiveFlow] : 0;

            return (
              <button
                key={iso}
                type="button"
                aria-pressed={selected}
                aria-label={dayAriaLabel(
                  date,
                  iso,
                  info
                    ? { ...info, flow: effectiveFlow, hasLog: effectiveHasLog }
                    : undefined,
                  f.longDay,
                )}
                onClick={() => {
                  if (inMonth) {
                    setQuickError(null);
                    setSelectedIso(iso);
                  } else {
                    goToMonth(toIsoMonth(date));
                  }
                }}
                className={cn(
                  "pressable relative flex min-h-13 flex-col items-center justify-center gap-1 rounded-xl py-1 outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/40 sm:min-h-16",
                  !inMonth && "text-muted-foreground/45 hover:bg-muted",
                  inMonth &&
                    !isPeriod &&
                    !isFertile &&
                    !isOvulation &&
                    !selected &&
                    "hover:bg-muted",
                  isPeriod && !selected && periodFlowTint(effectiveFlow),
                  isFertile && !selected && "bg-tip/12 hover:bg-tip/18",
                  isOvulation &&
                    !isPeriod &&
                    !selected &&
                    "bg-tip/14 hover:bg-tip/20",
                  isToday && "ring-2 ring-primary ring-inset",
                  selected && "bg-primary/14",
                )}
              >
                {/* Has-log dot in top-right corner so it never collides with phase marks */}
                {inMonth && effectiveHasLog ? (
                  <span
                    aria-hidden="true"
                    className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-primary"
                  />
                ) : null}

                {/* Day number badge: distinct shape per state */}
                <span
                  className={cn(
                    "num grid size-8 place-items-center rounded-full text-[0.875rem] leading-none font-semibold sm:size-8.5 sm:text-[0.9375rem]",
                    isPeriod && "bg-hue font-bold text-background",
                    isPredicted &&
                      "border-2 border-dashed border-hue font-bold text-hue",
                    isPossible &&
                      "border-2 border-dotted border-hue/55 text-foreground",
                    isOvulation &&
                      !isPeriod &&
                      !isPredicted &&
                      !isPossible &&
                      "font-extrabold text-tip ring-[2.5px] ring-tip",
                    isToday &&
                      !isPeriod &&
                      !isPredicted &&
                      !isOvulation &&
                      "font-extrabold text-primary",
                  )}
                >
                  {format(date, "d")}
                </span>

                {/* Secondary shape cues beneath number (non-colour-only distinction) */}
                <span
                  aria-hidden="true"
                  className="flex h-1.5 items-center justify-center gap-0.5"
                >
                  {flowStrength > 0 ? (
                    Array.from({ length: flowStrength }, (_, i) => (
                      <span
                        // biome-ignore lint/suspicious/noArrayIndexKey: static flow pips
                        key={i}
                        className="size-1 rounded-full bg-hue"
                      />
                    ))
                  ) : isOvulation ? (
                    <span className="size-1.5 rounded-full bg-tip" />
                  ) : isFertile ? (
                    <span className="h-1 w-3.5 rounded-full bg-tip/75" />
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>

        {/* Calendar legend */}
        <ul
          aria-label="Calendar key"
          className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 px-1 text-xs font-semibold text-muted-foreground"
        >
          <li className="flex items-center gap-1.5">
            <span aria-hidden="true" className="size-3 rounded-full bg-hue" />
            Period
          </li>
          <li className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="size-3 rounded-full border-2 border-dashed border-hue"
            />
            Predicted
          </li>
          <li className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="size-3 rounded-full border-2 border-dotted border-hue/55"
            />
            Could start
          </li>
          <li className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="flex h-3 w-4 items-center justify-center rounded bg-tip/15"
            >
              <span className="h-0.5 w-2.5 rounded-full bg-tip/80" />
            </span>
            Fertile
          </li>
          <li className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="grid size-3 place-items-center rounded-full ring-2 ring-tip"
            >
              <span className="size-1 rounded-full bg-tip" />
            </span>
            Ovulation
          </li>
          <li className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="size-1.5 rounded-full bg-primary"
            />
            Logged
          </li>
          <li className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="size-3 rounded border-2 border-primary"
            />
            Today
          </li>
        </ul>
      </section>

      <CycleDisclaimer isShared={!isOwner} />

      {/* Day detail sheet */}
      <SidePanel
        open={selectedIso !== null}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedIso(null);
            setQuickError(null);
          }
        }}
        eyebrow={sheetEyebrow}
        title={
          selectedIso ? formatLongIsoDate(selectedIso, f, today) : "Day log"
        }
        description={
          canEdit
            ? "Log flow, symptoms, mood, notes or period boundaries for this day."
            : "Flow, symptoms, mood and notes logged for this day."
        }
        className="hue-cycle"
      >
        {selectedIso && selectedDay ? (
          <div className="flex flex-col gap-5 pt-1">
            {/* Day phase badges */}
            {selectedDay.isPeriod ||
            selectedDay.isPredictedPeriod ||
            selectedDay.isPossibleStart ||
            selectedDay.isFertile ||
            selectedDay.isOvulation ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {selectedDay.isPeriod ? (
                  <span className="inline-flex h-7 items-center gap-1 rounded-full bg-hue-soft px-2.5 text-[0.8125rem] font-bold text-hue">
                    <DropletIcon
                      aria-hidden="true"
                      className="size-3.5 fill-hue-soft"
                    />
                    Logged period
                  </span>
                ) : null}
                {!selectedDay.isPeriod && selectedDay.isPredictedPeriod ? (
                  <span className="inline-flex h-7 items-center gap-1 rounded-full border border-dashed border-hue px-2.5 text-[0.8125rem] font-bold text-hue">
                    Predicted period
                  </span>
                ) : null}
                {!selectedDay.isPeriod &&
                !selectedDay.isPredictedPeriod &&
                selectedDay.isPossibleStart ? (
                  <span className="inline-flex h-7 items-center gap-1 rounded-full border border-dotted border-hue px-2.5 text-[0.8125rem] font-bold text-hue">
                    Period could start
                  </span>
                ) : null}
                {selectedDay.isOvulation ? (
                  <span className="inline-flex h-7 items-center gap-1 rounded-full bg-tip/15 px-2.5 text-[0.8125rem] font-bold text-tip">
                    Estimated ovulation
                  </span>
                ) : selectedDay.isFertile ? (
                  <span className="inline-flex h-7 items-center gap-1 rounded-full bg-tip/12 px-2.5 text-[0.8125rem] font-bold text-tip">
                    Fertile window
                  </span>
                ) : null}
              </div>
            ) : null}

            {/* Quick period actions for today or past days (edit access only) */}
            {canEdit && !isSelectedFuture ? (
              <div className="flex flex-col gap-2">
                {periodToEnd ? (
                  <div className="flex flex-col gap-1.5">
                    <Button
                      type="button"
                      className="h-12 w-full text-base md:h-11 md:text-[0.9375rem]"
                      disabled={quickPending !== null}
                      onClick={handleEndPeriodHere}
                    >
                      {quickPending === "end" ? (
                        <Spinner data-icon="inline-start" />
                      ) : (
                        <CheckIcon
                          data-icon="inline-start"
                          aria-hidden="true"
                        />
                      )}
                      End period here
                    </Button>
                    <p className="text-center text-xs text-muted-foreground">
                      {selectedIso === periodToEnd.startDate ? (
                        <>
                          Records a 1-day period on{" "}
                          <span className="num">
                            {formatIsoDate(selectedIso, f, today)}
                          </span>
                          .
                        </>
                      ) : (
                        <>
                          Records a{" "}
                          <span className="num">
                            {periodLengthDays(
                              periodToEnd.startDate,
                              selectedIso,
                            )}
                          </span>
                          -day period,{" "}
                          <span className="num">
                            {formatIsoDate(periodToEnd.startDate, f, today)} –{" "}
                            {formatIsoDate(selectedIso, f, today)}
                          </span>
                          .
                        </>
                      )}
                    </p>
                  </div>
                ) : null}

                {!coveringPeriod ? (
                  <Button
                    type="button"
                    variant="secondary"
                    className="h-12 w-full text-base md:h-11 md:text-[0.9375rem]"
                    disabled={quickPending !== null}
                    onClick={handleStartPeriodHere}
                  >
                    {quickPending === "start" ? (
                      <Spinner data-icon="inline-start" />
                    ) : (
                      <PlusIcon data-icon="inline-start" aria-hidden="true" />
                    )}
                    Start period here
                  </Button>
                ) : null}

                {coveringPeriod ? (
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-12 w-full bg-muted text-base hover:bg-foreground/8 md:h-11 md:text-[0.9375rem]"
                    onClick={() => {
                      setSelectedIso(null);
                      setPeriodSheet({
                        mode: "edit",
                        period: coveringPeriod,
                      });
                    }}
                  >
                    <PencilIcon data-icon="inline-start" aria-hidden="true" />
                    Edit period
                  </Button>
                ) : null}
                <InlineError message={quickError} />
              </div>
            ) : null}

            <div
              className={cn(
                (selectedDay.isPeriod ||
                  selectedDay.isPredictedPeriod ||
                  selectedDay.isFertile ||
                  selectedDay.isOvulation ||
                  (canEdit && !isSelectedFuture)) &&
                  "border-t border-foreground/7 pt-5",
              )}
            >
              <DayLogEditor
                key={`${actionOwnerId ?? ""}:${selectedIso}`}
                date={selectedIso}
                moodFirst={openToday && selectedIso === today}
                initialLog={selectedLog}
                isFuture={isSelectedFuture}
                readOnly={!canEdit}
                ownerId={actionOwnerId}
                onSaved={handleDayLogSaved}
              />
            </div>
          </div>
        ) : null}
      </SidePanel>

      {canEdit ? (
        <PeriodSheet
          state={periodSheet}
          today={today}
          ownerId={actionOwnerId}
          onOpenChange={(open) => {
            if (!open) setPeriodSheet(null);
          }}
        />
      ) : null}
    </div>
  );
}

/** Skeleton matching the Cycle calendar layout while it streams in. */
export function CycleCalendarSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <div>
        <div className="mb-3 flex items-center justify-between gap-2">
          <Skeleton className="h-7 w-40" />
          <div className="flex items-center gap-2">
            <Skeleton className="size-10 rounded-full" />
            <Skeleton className="size-10 rounded-full" />
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
          {Array.from({ length: 35 }, (_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: fixed calendar placeholders
            <Skeleton key={i} className="h-13 rounded-xl sm:h-16" />
          ))}
        </div>
        <div className="mt-4 flex gap-4 px-1">
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-4 w-20" />
        </div>
      </div>
    </div>
  );
}
