"use client";

import { useEffect, useState } from "react";
import { addPeriodAction, editPeriodAction } from "@/app/app/cycle/actions";
import { InlineError } from "@/components/app/inline-error";
import { SidePanel } from "@/components/app/side-panel";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import {
  CYCLE_LIMITS,
  type CyclePeriod,
  type IsoDate,
} from "@/lib/cycle-types";
import { IsoDatePicker } from "./iso-date-picker";

export type PeriodSheetState =
  | { mode: "log"; defaultStartDate?: IsoDate }
  | { mode: "edit"; period: CyclePeriod };

/**
 * Sheet/drawer for logging a new period or editing an existing period's
 * dates and notes. Ending an ongoing period has its own sheet
 * (`EndPeriodSheet`).
 */
export function PeriodSheet({
  state,
  today,
  ownerId,
  onOpenChange,
  onSuccess,
}: {
  state: PeriodSheetState | null;
  today: IsoDate;
  /** Shared cycle owner id when editing someone else's cycle; omitted for own data. */
  ownerId?: string;
  onOpenChange: (open: boolean) => void;
  onSuccess?: (period: CyclePeriod) => void;
}) {
  const [startDate, setStartDate] = useState<IsoDate>(today);
  const [hasEndDate, setHasEndDate] = useState(false);
  const [endDate, setEndDate] = useState<IsoDate>(today);
  const [notes, setNotes] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!state) return;
    setError(null);
    setPending(false);
    if (state.mode === "log") {
      const start = state.defaultStartDate ?? today;
      setStartDate(start);
      setHasEndDate(false);
      setEndDate(start > today ? today : start);
      setNotes("");
    } else {
      setStartDate(state.period.startDate);
      setHasEndDate(state.period.endDate !== null);
      setEndDate(state.period.endDate ?? today);
      setNotes(state.period.notes);
    }
  }, [state, today]);

  const title = state?.mode === "edit" ? "Edit period" : "Log period";

  const description =
    state?.mode === "edit"
      ? "Adjust the start day, end day or notes for this period."
      : ownerId
        ? "Record when this period started, and optionally when it ended."
        : "Record when your period started, and optionally when it ended.";

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!state || pending) return;
    setError(null);

    if (hasEndDate && endDate < startDate) {
      setError("End day can't be before the start day.");
      return;
    }

    setPending(true);
    try {
      const result =
        state.mode === "log"
          ? await addPeriodAction(
              {
                startDate,
                endDate: hasEndDate ? endDate : null,
                notes: notes.trim(),
              },
              ownerId,
            )
          : await editPeriodAction(
              state.period.id,
              {
                startDate,
                endDate: hasEndDate ? endDate : null,
                notes: notes.trim(),
              },
              ownerId,
            );

      if ("error" in result) {
        setError(result.error);
        return;
      }

      toast.success(state.mode === "edit" ? "Period updated" : "Period logged");
      onSuccess?.(result.period);
      onOpenChange(false);
    } catch {
      setError("Couldn't save right now. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <SidePanel
      open={state !== null}
      onOpenChange={onOpenChange}
      eyebrow="Cycle"
      title={title}
      description={description}
      className="hue-cycle"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-5 pt-1">
        <div className="space-y-2">
          <Label htmlFor="period-start-date" className="text-sm font-bold">
            First day
          </Label>
          <IsoDatePicker
            id="period-start-date"
            value={startDate}
            maxDate={today}
            referenceToday={today}
            onChange={(next) => {
              setStartDate(next);
              if (endDate < next) setEndDate(next);
            }}
            className="h-12 rounded-2xl md:h-11"
          />
        </div>

        <div className="flex flex-col divide-y divide-foreground/7 overflow-hidden rounded-3xl bg-muted">
          <div className="flex min-h-14 items-center justify-between gap-3 px-4 py-2.5">
            <div className="min-w-0">
              <Label
                htmlFor="period-has-end"
                className="text-[0.9375rem] font-semibold text-foreground"
              >
                Has it ended?
              </Label>
              <p className="text-[0.8125rem] text-muted-foreground">
                {ownerId
                  ? "Leave off if this period is still going."
                  : "Leave off if your period is still going."}
              </p>
            </div>
            <Switch
              id="period-has-end"
              checked={hasEndDate}
              onCheckedChange={(checked) => {
                setHasEndDate(checked);
                if (checked && endDate < startDate) {
                  setEndDate(startDate);
                }
              }}
            />
          </div>

          {hasEndDate ? (
            <div className="flex flex-col gap-2 px-4 py-3">
              <Label
                htmlFor="period-end-date"
                className="text-[0.9375rem] font-semibold"
              >
                Last day
              </Label>
              <IsoDatePicker
                id="period-end-date"
                value={endDate}
                minDate={startDate}
                maxDate={today}
                referenceToday={today}
                onChange={setEndDate}
                className="h-12 rounded-2xl md:h-11"
              />
            </div>
          ) : null}
        </div>

        <div className="space-y-2">
          <Label htmlFor="period-notes" className="text-sm font-bold">
            Notes{" "}
            <span className="font-normal text-muted-foreground">
              (optional)
            </span>
          </Label>
          <Textarea
            id="period-notes"
            name="period-notes"
            autoComplete="off"
            maxLength={CYCLE_LIMITS.notesMax}
            rows={3}
            placeholder="Anything you'd like to note about this period…"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
        </div>

        <InlineError message={error} />

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="ghost"
            size="lg"
            className="h-12 bg-muted md:h-11"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            size="lg"
            className="h-12 md:h-11"
            disabled={pending}
          >
            {pending ? <Spinner data-icon="inline-start" /> : null}
            {state?.mode === "edit" ? "Save changes" : "Log period"}
          </Button>
        </div>
      </form>
    </SidePanel>
  );
}
