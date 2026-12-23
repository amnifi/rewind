"use client";

import {
  CheckIcon,
  CircleDotIcon,
  DropletIcon,
  InfoIcon,
  PencilIcon,
  PlusIcon,
  SettingsIcon,
  Share2Icon,
  SparklesIcon,
} from "lucide-react";
import { useState } from "react";
import {
  addPeriodAction,
  saveCycleSettingsAction,
} from "@/app/app/cycle/actions";
import { InlineError } from "@/components/app/inline-error";
import { NumberInput } from "@/components/reminders/number-input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { useDateFormat } from "@/components/use-date-format";
import {
  CYCLE_LIMITS,
  type CycleOverview,
  type CycleShare,
  type CycleViewer,
  type IsoDate,
  type SharedCycle,
} from "@/lib/cycle-types";
import { cn } from "@/lib/utils";
import {
  confidenceSummary,
  diffIsoDays,
  formatIsoDate,
  formatIsoRange,
  formatLongIsoDate,
  periodLengthDays,
  pluralDays,
  relativeDayLabel,
  statusCopy,
} from "./cycle-format";
import { CycleIllustration } from "./cycle-illustration";
import { CycleRing } from "./cycle-ring";
import { CycleSettingsSheet } from "./cycle-settings-sheet";
import { CycleShareSheet } from "./cycle-share-sheet";
import { DayLogEditor } from "./day-log-editor";
import { EndPeriodSheet } from "./end-period-sheet";
import { IsoDatePicker } from "./iso-date-picker";
import { PeriodSheet, type PeriodSheetState } from "./period-sheet";

/**
 * Cycle home: empty onboarding state when nothing is logged yet, or the full
 * cycle overview (ring, status, primary action, coming up, today's log,
 * disclaimer, sharing sheet and settings sheet).
 */
export function CycleHome({
  overview,
  viewer,
  shares,
  sharedWithMe,
}: {
  overview: CycleOverview;
  viewer: CycleViewer;
  shares: CycleShare[];
  sharedWithMe: SharedCycle[];
}) {
  const f = useDateFormat();
  const [periodSheet, setPeriodSheet] = useState<PeriodSheetState | null>(null);
  const [endOpen, setEndOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  const isOwner = viewer.role === "owner";
  const canEdit = viewer.canEdit;
  const actionOwnerId = isOwner ? undefined : viewer.ownerId;
  const ownerName = isOwner ? undefined : viewer.owner.name;

  const isEmpty =
    overview.cycleDay === null &&
    overview.activePeriod === null &&
    overview.prediction === null &&
    overview.history.length === 0;

  const dateLine = (
    <p className="min-w-0 text-[0.9375rem] font-medium text-muted-foreground">
      <time dateTime={overview.today}>
        {formatLongIsoDate(overview.today, f, overview.today)}
      </time>
    </p>
  );

  if (isEmpty) {
    if (!isOwner) {
      return (
        <div className="flex flex-col gap-6">
          <section className="mx-auto flex w-full max-w-xl animate-rise flex-col items-center gap-3 rounded-3xl bg-muted px-6 py-10 text-center">
            <CycleIllustration />
            <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">
              {viewer.owner.name} hasn&apos;t logged a period yet
            </h2>
            <p className="max-w-sm text-sm/relaxed text-muted-foreground">
              {canEdit
                ? "Log a period to start seeing cycle phases and upcoming estimates."
                : `When ${viewer.owner.name} logs a period, cycle status and estimates will appear here.`}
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
          </section>

          <CycleDisclaimer isShared className="mx-auto max-w-xl" />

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
        <div className="flex items-center justify-between gap-3">
          {dateLine}
          <Button
            type="button"
            variant="secondary"
            size="icon-lg"
            aria-label="Share your cycle"
            title="Share"
            onClick={() => setShareOpen(true)}
          >
            <Share2Icon aria-hidden="true" />
          </Button>
        </div>

        <CycleEmptyOnboarding overview={overview} />

        <CycleShareSheet
          open={shareOpen}
          onOpenChange={setShareOpen}
          initialShares={shares}
          initialSharedWithMe={sharedWithMe}
        />
      </div>
    );
  }

  const { headline, subline } = statusCopy(overview, ownerName);
  // An open period stays "this period" until it is ended, even past the
  // typical length that predictions assume for it.
  const ongoingPeriod = overview.openPeriod;
  const activePeriod = ongoingPeriod ?? overview.activePeriod;
  const periodDay = activePeriod
    ? Math.max(1, diffIsoDays(activePeriod.startDate, overview.today) + 1)
    : null;
  const cycleLength =
    overview.prediction?.averageCycleLength ?? overview.settings.cycleLength;
  const periodLength =
    overview.prediction?.averagePeriodLength ?? overview.settings.periodLength;
  const isLate =
    overview.daysUntilNextPeriod !== null && overview.daysUntilNextPeriod < 0;
  const confidence = overview.prediction
    ? confidenceSummary(
        overview.prediction.basedOnCycles,
        overview.prediction.confidence,
        ownerName,
        overview.prediction.trend,
      )
    : null;

  return (
    <div className="flex flex-col gap-6">
      {/* Date line + owner-only share & settings controls */}
      <div className="flex items-center justify-between gap-3">
        {dateLine}
        {isOwner ? (
          <div className="flex shrink-0 items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="icon-lg"
              aria-label="Share your cycle"
              title="Share"
              onClick={() => setShareOpen(true)}
            >
              <Share2Icon aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="icon-lg"
              aria-label="Cycle settings"
              title="Cycle settings"
              onClick={() => setSettingsOpen(true)}
            >
              <SettingsIcon aria-hidden="true" className="size-4.5" />
            </Button>
          </div>
        ) : null}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start">
        {/* Today: the ring, the status and the main actions */}
        <section
          aria-labelledby="cycle-status-heading"
          className="flex animate-rise flex-col items-center gap-5 rounded-3xl bg-muted px-4 pt-6 pb-4 sm:px-6"
        >
          <CycleRing
            cycleDay={overview.cycleDay}
            phase={overview.phase}
            cycleLength={cycleLength}
            periodLength={periodLength}
            lutealLength={overview.settings.lutealLength}
            isLate={isLate}
            periodDay={ongoingPeriod ? periodDay : null}
          />

          <div className="flex flex-col items-center gap-1 text-center">
            <h2
              id="cycle-status-heading"
              className="text-xl/tight font-extrabold tracking-tight text-balance"
            >
              {headline}
            </h2>
            <p className="max-w-sm text-[0.9375rem]/relaxed text-muted-foreground">
              {subline}
            </p>
          </div>

          {canEdit ? (
            <div className="flex w-full flex-wrap gap-2.5">
              {ongoingPeriod ? (
                <Button
                  type="button"
                  className="h-12 min-w-0 flex-1 text-base md:h-11 md:text-[0.9375rem]"
                  onClick={() => setEndOpen(true)}
                >
                  <CheckIcon data-icon="inline-start" aria-hidden="true" />
                  End period
                </Button>
              ) : !activePeriod ? (
                <Button
                  type="button"
                  className="h-12 min-w-0 flex-1 text-base md:h-11 md:text-[0.9375rem]"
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
              <Button
                variant="secondary"
                className={cn(
                  "h-12 px-5 text-base md:h-11 md:text-[0.9375rem]",
                  ongoingPeriod || !activePeriod ? "shrink-0" : "flex-1",
                )}
                render={<a href="#cycle-today-log" />}
                nativeButton={false}
              >
                Log today
              </Button>
            </div>
          ) : null}
        </section>

        <div className="flex min-w-0 flex-col gap-6">
          {/* This period */}
          {activePeriod && periodDay !== null ? (
            <GroupedSection id="cycle-this-period" title="This period">
              <div className="flex min-h-15 items-center gap-3 px-4 py-2.5">
                <RowIcon
                  icon={DropletIcon}
                  className="hue-cycle bg-hue-soft text-hue [&_svg]:fill-hue-soft"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-base font-semibold">
                    Started{" "}
                    <span className="num">
                      {formatLongIsoDate(
                        activePeriod.startDate,
                        f,
                        overview.today,
                      )}
                    </span>
                  </p>
                  <p className="num text-[0.8125rem] text-muted-foreground">
                    {activePeriod.endDate
                      ? `Ended ${formatIsoDate(activePeriod.endDate, f, overview.today)}, ${pluralDays(periodLengthDays(activePeriod.startDate, activePeriod.endDate))}`
                      : `Day ${periodDay} · usually lasts about ${pluralDays(periodLength)}`}
                  </p>
                  {activePeriod.updatedBy ? (
                    <p className="text-xs text-muted-foreground">
                      Edited by {activePeriod.updatedBy.name}
                    </p>
                  ) : null}
                </div>
                {canEdit ? (
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-10 shrink-0 bg-background px-4 hover:bg-background/70"
                    aria-label="Edit this period"
                    onClick={() =>
                      setPeriodSheet({ mode: "edit", period: activePeriod })
                    }
                  >
                    <PencilIcon data-icon="inline-start" aria-hidden="true" />
                    Edit
                  </Button>
                ) : null}
              </div>
            </GroupedSection>
          ) : null}

          {/* Coming up */}
          {overview.prediction ? (
            <GroupedSection
              id="cycle-coming-up"
              title="Coming up"
              aside={confidence?.badge}
              footer={
                confidence ? (
                  <>
                    {confidence.text} · Typical{" "}
                    <span className="num">
                      {overview.prediction.averageCycleLength}
                    </span>
                    -day cycle,{" "}
                    <span className="num">
                      {overview.prediction.averagePeriodLength}
                    </span>
                    -day period.
                  </>
                ) : null
              }
            >
              <ComingUpRow
                icon={DropletIcon}
                iconClass="hue-cycle bg-hue-soft text-hue [&_svg]:fill-hue-soft"
                label="Next period"
                dateText={formatIsoRange(
                  overview.prediction.nextPeriodStart,
                  overview.prediction.nextPeriodEnd,
                  f,
                  overview.today,
                )}
                extra={`Likely start ${formatIsoRange(
                  overview.prediction.nextPeriodEarliest,
                  overview.prediction.nextPeriodLatest,
                  f,
                  overview.today,
                )}`}
                meta={relativeDayLabel(
                  overview.today,
                  overview.prediction.nextPeriodStart,
                )}
              />
              <ComingUpRow
                icon={SparklesIcon}
                iconClass="bg-tip/12 text-tip"
                label="Fertile window"
                dateText={formatIsoRange(
                  overview.prediction.fertileStart,
                  overview.prediction.fertileEnd,
                  f,
                  overview.today,
                )}
                meta={relativeDayLabel(
                  overview.today,
                  overview.prediction.fertileStart,
                )}
              />
              <ComingUpRow
                icon={CircleDotIcon}
                iconClass="bg-tip/12 text-tip"
                label="Ovulation"
                dateText={formatIsoDate(
                  overview.prediction.ovulationDate,
                  f,
                  overview.today,
                )}
                meta={relativeDayLabel(
                  overview.today,
                  overview.prediction.ovulationDate,
                )}
              />
            </GroupedSection>
          ) : null}

          {/* Today's log on the grouped fill */}
          <section
            id="cycle-today-log"
            aria-labelledby="cycle-today-heading"
            className="scroll-mt-24 rounded-3xl bg-muted p-4 sm:p-5"
          >
            <header className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
              <h2
                id="cycle-today-heading"
                className="text-xl font-extrabold tracking-tight"
              >
                Today&apos;s log
              </h2>
              <time
                dateTime={overview.today}
                className="text-[0.8125rem] text-muted-foreground"
              >
                {formatIsoDate(overview.today, f, overview.today)}
              </time>
            </header>
            <DayLogEditor
              key={`${actionOwnerId ?? ""}:${overview.today}`}
              date={overview.today}
              initialLog={overview.todayLog}
              readOnly={!canEdit}
              ownerId={actionOwnerId}
              onFill
            />
          </section>
        </div>
      </div>

      {/* Plain estimate & non-medical disclaimer */}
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
      {canEdit && ongoingPeriod ? (
        <EndPeriodSheet
          period={ongoingPeriod}
          today={overview.today}
          ownerId={actionOwnerId}
          open={endOpen}
          onOpenChange={setEndOpen}
        />
      ) : null}
      {isOwner ? (
        <>
          <CycleSettingsSheet
            open={settingsOpen}
            settings={overview.settings}
            onOpenChange={setSettingsOpen}
          />
          <CycleShareSheet
            open={shareOpen}
            onOpenChange={setShareOpen}
            initialShares={shares}
            initialSharedWithMe={sharedWithMe}
          />
        </>
      ) : null}
    </div>
  );
}

/** A section heading over an inset grouped list, iOS Settings style. */
function GroupedSection({
  id,
  title,
  aside,
  footer,
  children,
}: {
  id: string;
  title: string;
  /** A small pill beside the heading, e.g. the confidence badge. */
  aside?: string;
  /** A muted footnote under the list. */
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={`${id}-heading`}>
      <header className="mb-2 flex flex-wrap items-baseline justify-between gap-2 px-1">
        <h2
          id={`${id}-heading`}
          className="text-xl font-extrabold tracking-tight"
        >
          {title}
        </h2>
        {aside ? (
          <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-bold text-muted-foreground">
            {aside}
          </span>
        ) : null}
      </header>
      <div className="flex flex-col divide-y divide-foreground/7 overflow-hidden rounded-3xl bg-muted">
        {children}
      </div>
      {footer ? (
        <p className="mt-2 px-4 text-xs/relaxed text-muted-foreground">
          {footer}
        </p>
      ) : null}
    </section>
  );
}

function RowIcon({
  icon: Icon,
  className,
}: {
  icon: typeof DropletIcon;
  className: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-xl [&_svg]:size-4.5",
        className,
      )}
    >
      <Icon />
    </span>
  );
}

function ComingUpRow({
  icon,
  iconClass,
  label,
  dateText,
  meta,
  extra,
}: {
  icon: typeof DropletIcon;
  iconClass: string;
  label: string;
  dateText: string;
  /** Relative day, shown big on the right ("In 6 days"). */
  meta: string;
  /** A muted line under the dates, e.g. the likely start range. */
  extra?: string;
}) {
  return (
    <div className="flex min-h-15 items-center gap-3 px-4 py-2.5">
      <RowIcon icon={icon} className={iconClass} />
      <div className="min-w-0 flex-1">
        <p className="text-base font-semibold">{label}</p>
        <p className="num text-[0.8125rem] text-muted-foreground">{dateText}</p>
        {extra ? (
          <p className="num text-[0.8125rem] text-muted-foreground">{extra}</p>
        ) : null}
      </div>
      <span className="num shrink-0 text-right text-[0.9375rem] font-bold">
        {meta}
      </span>
    </div>
  );
}

/** First-run onboarding when the user has logged no periods yet. */
function CycleEmptyOnboarding({ overview }: { overview: CycleOverview }) {
  const [startDate, setStartDate] = useState<IsoDate>(overview.today);
  const [cycleLength, setCycleLength] = useState(overview.settings.cycleLength);
  const [periodLength, setPeriodLength] = useState(
    overview.settings.periodLength,
  );
  const [lutealLength, setLutealLength] = useState(
    overview.settings.lutealLength,
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleStart(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;
    setError(null);
    setPending(true);

    try {
      const settingsChanged =
        cycleLength !== overview.settings.cycleLength ||
        periodLength !== overview.settings.periodLength ||
        lutealLength !== overview.settings.lutealLength;

      if (settingsChanged) {
        const settingsRes = await saveCycleSettingsAction({
          cycleLength,
          periodLength,
          lutealLength,
        });
        if ("error" in settingsRes) {
          setError(settingsRes.error);
          return;
        }
      }

      const periodRes = await addPeriodAction({ startDate });
      if ("error" in periodRes) {
        setError(periodRes.error);
        return;
      }

      toast.success("Period logged");
    } catch {
      setError("Couldn't save your period. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="mx-auto flex w-full max-w-xl animate-rise flex-col items-center rounded-3xl bg-muted p-6 sm:p-8">
        <CycleIllustration className="mb-2" />
        <h2 className="text-center text-2xl/tight font-extrabold tracking-tight sm:text-[1.75rem]/tight">
          When did your last period start?
        </h2>
        <p className="mt-2 max-w-md text-center text-sm/relaxed text-muted-foreground">
          Add the first day of your most recent period and your typical lengths
          to see cycle phases and upcoming estimates.
        </p>

        <form
          onSubmit={handleStart}
          className="mt-6 flex w-full flex-col gap-5"
        >
          <div className="space-y-2">
            <Label
              htmlFor="onboarding-start-date"
              className="text-sm font-bold"
            >
              Last period start date
            </Label>
            <IsoDatePicker
              id="onboarding-start-date"
              value={startDate}
              maxDate={overview.today}
              referenceToday={overview.today}
              onChange={setStartDate}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label
                htmlFor="onboarding-cycle-length"
                className="text-xs font-bold text-muted-foreground"
              >
                Cycle length (days)
              </Label>
              <NumberInput
                id="onboarding-cycle-length"
                name="cycleLength"
                autoComplete="off"
                value={cycleLength}
                min={CYCLE_LIMITS.cycleLength.min}
                max={CYCLE_LIMITS.cycleLength.max}
                onValueChange={setCycleLength}
                className="tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="onboarding-period-length"
                className="text-xs font-bold text-muted-foreground"
              >
                Period length (days)
              </Label>
              <NumberInput
                id="onboarding-period-length"
                name="periodLength"
                autoComplete="off"
                value={periodLength}
                min={CYCLE_LIMITS.periodLength.min}
                max={CYCLE_LIMITS.periodLength.max}
                onValueChange={setPeriodLength}
                className="tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="onboarding-luteal-length"
                className="text-xs font-bold text-muted-foreground"
              >
                Luteal phase (days)
              </Label>
              <NumberInput
                id="onboarding-luteal-length"
                name="lutealLength"
                autoComplete="off"
                value={lutealLength}
                min={CYCLE_LIMITS.lutealLength.min}
                max={CYCLE_LIMITS.lutealLength.max}
                onValueChange={setLutealLength}
                className="tabular-nums"
              />
            </div>
          </div>

          <InlineError message={error} />

          <Button
            type="submit"
            size="lg"
            className="h-12 w-full text-base md:h-11 md:text-[0.9375rem]"
            disabled={pending}
          >
            {pending ? <Spinner data-icon="inline-start" /> : null}
            Save and start tracking
          </Button>
        </form>
      </section>

      <CycleDisclaimer className="mx-auto max-w-xl" />
    </div>
  );
}

/** Plain, non-clinical notice shown on Cycle views. */
export function CycleDisclaimer({
  className,
  isShared = false,
}: {
  className?: string;
  isShared?: boolean;
}) {
  return (
    <p
      className={cn(
        "flex items-start gap-2 px-1 text-xs/relaxed text-muted-foreground",
        className,
      )}
    >
      <InfoIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
      <span>
        {isShared
          ? "Predictions are estimates based on logged cycles and are not contraception or medical advice."
          : "Predictions are estimates based on your logged cycles and are not contraception or medical advice. Only you and people you share with can see your cycle data."}
      </span>
    </p>
  );
}

/** Skeleton shaped like Cycle Home while data streams in. */
export function CycleHomeSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-5 w-44" />
        <div className="flex gap-2">
          <Skeleton className="size-11 rounded-full" />
          <Skeleton className="size-11 rounded-full" />
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start">
        <div className="flex flex-col items-center gap-5 rounded-3xl bg-muted px-4 pt-6 pb-4 sm:px-6">
          <Skeleton className="size-60 rounded-full bg-foreground/6 sm:size-64" />
          <Skeleton className="h-6 w-48 bg-foreground/6" />
          <Skeleton className="h-12 w-full rounded-full bg-foreground/6 md:h-11" />
        </div>
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <Skeleton className="ml-1 h-6 w-28" />
            <Skeleton className="h-48 rounded-3xl" />
          </div>
          <Skeleton className="h-56 rounded-3xl" />
        </div>
      </div>
    </div>
  );
}
