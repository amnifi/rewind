"use client";

import { addDays } from "date-fns";
import { useEffect, useId, useState } from "react";
import { editPeriodAction, endPeriodAction } from "@/app/app/cycle/actions";
import { InlineError } from "@/components/app/inline-error";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { useDateFormat } from "@/components/use-date-format";
import type { CyclePeriod, IsoDate } from "@/lib/cycle-types";
import {
  diffIsoDays,
  formatIsoDate,
  formatLongIsoDate,
  parseIsoDate,
  periodLengthDays,
  pluralDays,
  toIsoDate,
} from "./cycle-format";
import { IsoDatePicker } from "./iso-date-picker";

const choiceClass =
  "pressable flex min-h-16 w-full cursor-pointer items-center gap-3 rounded-[1.125rem] bg-muted p-3.5 text-left transition-colors has-checked:bg-secondary has-checked:ring-2 has-checked:ring-primary has-checked:ring-inset has-focus-visible:ring-3 has-focus-visible:ring-ring/40 has-disabled:cursor-not-allowed has-disabled:opacity-50";

/** The radio dot: a hollow ring, filled violet with a white centre when picked. */
const dotClass =
  "size-5.5 shrink-0 rounded-full border-2 border-muted-foreground/60 bg-background transition-[border-width,border-color] peer-checked:border-7 peer-checked:border-primary";

/**
 * Ends an ongoing period: "Today" ends it now in one tap, "Another day"
 * opens a date picker bounded from the period's first day to today. A bottom
 * drawer on phones and a dialog on desktop (`Dialog` handles both). Uses the
 * same `endPeriodAction` as the calendar's "End period here", and the toast's
 * Undo reopens the period with `editPeriodAction`.
 */
export function EndPeriodSheet({
  period,
  today,
  ownerId,
  open,
  onOpenChange,
}: {
  /** The ongoing period (no end day yet). */
  period: CyclePeriod;
  today: IsoDate;
  /** Shared cycle owner id when editing someone else's cycle; omitted for own data. */
  ownerId?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const f = useDateFormat();
  const groupName = useId();
  const startedToday = period.startDate >= today;
  const yesterday = toIsoDate(addDays(parseIsoDate(today), -1));
  // Started before today, so yesterday is never before the first day.
  const defaultOther = startedToday ? today : yesterday;

  const [mode, setMode] = useState<"today" | "other">("today");
  const [otherDate, setOtherDate] = useState<IsoDate>(defaultOther);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Start fresh every time the sheet opens.
  useEffect(() => {
    if (!open) return;
    setMode("today");
    setOtherDate(defaultOther);
    setPending(false);
    setError(null);
  }, [open, defaultOther]);

  const endDate = mode === "today" ? today : otherDate;
  const length = periodLengthDays(period.startDate, endDate);
  const startText = formatLongIsoDate(period.startDate, f, today);
  const daysAgo = diffIsoDays(endDate, today);

  async function handleConfirm() {
    if (pending) return;
    if (endDate < period.startDate || endDate > today) {
      setError("Pick a day between the first day and today.");
      return;
    }
    setError(null);
    setPending(true);
    try {
      const result = await endPeriodAction(period.id, endDate, ownerId);
      if ("error" in result) {
        setError(result.error);
        return;
      }
      onOpenChange(false);
      toast.undoable(
        `Period ended ${daysAgo === 0 ? "today" : formatIsoDate(endDate, f, today)}`,
        {
          description: pluralDays(length),
          onUndo: async () => {
            try {
              const reopened = await editPeriodAction(
                period.id,
                { endDate: null },
                ownerId,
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
      setError("Couldn't save right now. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="hue-cycle gap-0 px-4 pt-2 pb-5 sm:max-w-md sm:p-6">
        <DialogTitle className="pr-10 text-xl/tight font-extrabold tracking-tight">
          End period
        </DialogTitle>
        <DialogDescription className="mt-1.5 pr-8 text-[0.9375rem]">
          Started <span className="num">{startText}</span>. When did it end?
        </DialogDescription>

        <div
          role="radiogroup"
          aria-label="When did it end?"
          className="mt-5 flex flex-col gap-2.5"
        >
          <label className={choiceClass}>
            <input
              type="radio"
              name={groupName}
              value="today"
              checked={mode === "today"}
              onChange={() => setMode("today")}
              className="peer sr-only"
            />
            <span aria-hidden="true" className={dotClass} />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-base font-bold text-foreground">Today</span>
              <span className="num text-[0.8125rem] text-muted-foreground">
                {formatLongIsoDate(today, f, today)}
              </span>
            </span>
          </label>
          <label className={choiceClass}>
            <input
              type="radio"
              name={groupName}
              value="other"
              checked={mode === "other"}
              disabled={startedToday}
              onChange={() => setMode("other")}
              className="peer sr-only"
            />
            <span aria-hidden="true" className={dotClass} />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-base font-bold text-foreground">
                Another day
              </span>
              <span className="text-[0.8125rem] text-muted-foreground">
                {startedToday
                  ? "It only started today"
                  : "Pick the last day of bleeding"}
              </span>
            </span>
          </label>
        </div>

        {mode === "other" ? (
          <div className="mt-3 flex animate-rise flex-col gap-2">
            <IsoDatePicker
              aria-label="Last day of the period"
              value={otherDate}
              minDate={period.startDate}
              maxDate={today}
              referenceToday={today}
              onChange={(next) => {
                setOtherDate(next);
                setError(null);
              }}
              className="h-12 rounded-2xl md:h-11"
            />
            <p className="px-0.5 text-xs text-muted-foreground">
              Only days since it started on{" "}
              <span className="num">{startText}</span>.
            </p>
          </div>
        ) : null}

        <div className="mt-4 flex items-baseline justify-between gap-3 px-0.5">
          <span className="text-sm text-muted-foreground">Period length</span>
          <output className="num text-[0.9375rem] font-bold">
            {pluralDays(length)}
          </output>
        </div>

        <InlineError message={error} className="mt-3" />

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="ghost"
            className="h-12 bg-muted sm:h-10 sm:px-5"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            className="h-12 text-base sm:h-10 sm:px-5 sm:text-sm"
            disabled={pending}
            onClick={() => void handleConfirm()}
          >
            {pending ? <Spinner data-icon="inline-start" /> : null}
            End period
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
