"use client";

import { useEffect, useState } from "react";
import { saveCycleSettingsAction } from "@/app/app/cycle/actions";
import { InlineError } from "@/components/app/inline-error";
import { SidePanel } from "@/components/app/side-panel";
import { NumberInput } from "@/components/reminders/number-input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { CYCLE_LIMITS, type CycleSettings } from "@/lib/cycle-types";

/**
 * Sheet/drawer for typical cycle, period and luteal lengths. Bounded by
 * `CYCLE_LIMITS` and opened from the gear button on Cycle Home.
 */
export function CycleSettingsSheet({
  open,
  settings,
  onOpenChange,
}: {
  open: boolean;
  settings: CycleSettings;
  onOpenChange: (open: boolean) => void;
}) {
  const [cycleLength, setCycleLength] = useState(settings.cycleLength);
  const [periodLength, setPeriodLength] = useState(settings.periodLength);
  const [lutealLength, setLutealLength] = useState(settings.lutealLength);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setCycleLength(settings.cycleLength);
    setPeriodLength(settings.periodLength);
    setLutealLength(settings.lutealLength);
    setError(null);
    setPending(false);
  }, [open, settings]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;
    setError(null);
    setPending(true);
    try {
      const result = await saveCycleSettingsAction({
        cycleLength,
        periodLength,
        lutealLength,
      });
      if ("error" in result) {
        setError(result.error);
        return;
      }
      toast.success("Cycle lengths saved");
      onOpenChange(false);
    } catch {
      setError("Couldn't save settings. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <SidePanel
      open={open}
      onOpenChange={onOpenChange}
      eyebrow="Cycle"
      title="Cycle lengths"
      description="Set your typical cycle, period and luteal phase lengths."
      className="hue-cycle"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-5 pt-1">
        <p className="text-sm text-muted-foreground">
          Used for estimates until at least two completed cycles are logged, and
          as the luteal offset for ovulation.
        </p>

        <div className="flex flex-col divide-y divide-foreground/7 overflow-hidden rounded-3xl bg-muted">
          <div className="flex min-h-15 items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <Label
                htmlFor="setting-cycle-length"
                className="text-[0.9375rem] font-semibold text-foreground"
              >
                Typical cycle length
              </Label>
              <p className="text-[0.8125rem]/snug text-muted-foreground">
                From the first day of one period to the first day of the next.
              </p>
              <p className="num text-xs text-muted-foreground">
                {CYCLE_LIMITS.cycleLength.min}–{CYCLE_LIMITS.cycleLength.max}{" "}
                days
              </p>
            </div>
            <NumberInput
              id="setting-cycle-length"
              name="cycleLength"
              autoComplete="off"
              aria-describedby="setting-cycle-length-unit"
              value={cycleLength}
              min={CYCLE_LIMITS.cycleLength.min}
              max={CYCLE_LIMITS.cycleLength.max}
              onValueChange={setCycleLength}
              className="num w-20 shrink-0 bg-background text-center"
            />
            <span
              id="setting-cycle-length-unit"
              className="w-8 shrink-0 text-sm text-muted-foreground"
            >
              days
            </span>
          </div>
          <div className="flex min-h-15 items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <Label
                htmlFor="setting-period-length"
                className="text-[0.9375rem] font-semibold text-foreground"
              >
                Typical period length
              </Label>
              <p className="num text-xs text-muted-foreground">
                {CYCLE_LIMITS.periodLength.min}–{CYCLE_LIMITS.periodLength.max}{" "}
                days
              </p>
            </div>
            <NumberInput
              id="setting-period-length"
              name="periodLength"
              autoComplete="off"
              aria-describedby="setting-period-length-unit"
              value={periodLength}
              min={CYCLE_LIMITS.periodLength.min}
              max={CYCLE_LIMITS.periodLength.max}
              onValueChange={setPeriodLength}
              className="num w-20 shrink-0 bg-background text-center"
            />
            <span
              id="setting-period-length-unit"
              className="w-8 shrink-0 text-sm text-muted-foreground"
            >
              days
            </span>
          </div>
          <div className="flex min-h-15 items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <Label
                htmlFor="setting-luteal-length"
                className="text-[0.9375rem] font-semibold text-foreground"
              >
                Luteal phase length
              </Label>
              <p className="text-[0.8125rem]/snug text-muted-foreground">
                Days from ovulation to your next period (often around 14).
              </p>
              <p className="num text-xs text-muted-foreground">
                {CYCLE_LIMITS.lutealLength.min}–{CYCLE_LIMITS.lutealLength.max}{" "}
                days
              </p>
            </div>
            <NumberInput
              id="setting-luteal-length"
              name="lutealLength"
              autoComplete="off"
              aria-describedby="setting-luteal-length-unit"
              value={lutealLength}
              min={CYCLE_LIMITS.lutealLength.min}
              max={CYCLE_LIMITS.lutealLength.max}
              onValueChange={setLutealLength}
              className="num w-20 shrink-0 bg-background text-center"
            />
            <span
              id="setting-luteal-length-unit"
              className="w-8 shrink-0 text-sm text-muted-foreground"
            >
              days
            </span>
          </div>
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
            Save lengths
          </Button>
        </div>
      </form>
    </SidePanel>
  );
}
