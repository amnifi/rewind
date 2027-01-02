"use client";

import { useState } from "react";
import { saveCycleSettingsAction } from "@/app/app/cycle/actions";
import { InlineError } from "@/components/app/inline-error";
import { NumberInput } from "@/components/reminders/number-input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import {
  CYCLE_LIMITS,
  type CycleSettings,
  changedCycleSettings,
} from "@/lib/cycle-types";
import { SettingsSection } from "./settings-panels";

export function CycleSettingsForm({ settings }: { settings: CycleSettings }) {
  const [cycleLength, setCycleLength] = useState(settings.cycleLength);
  const [periodLength, setPeriodLength] = useState(settings.periodLength);
  const [lutealLength, setLutealLength] = useState(settings.lutealLength);
  const [moodCheckInsEnabled, setMoodCheckInsEnabled] = useState(
    settings.moodCheckInsEnabled ?? true,
  );
  const [periodCheckInsEnabled, setPeriodCheckInsEnabled] = useState(
    settings.periodCheckInsEnabled ?? true,
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const changes = changedCycleSettings(settings, {
    moodCheckInsEnabled,
    periodCheckInsEnabled,
    cycleLength,
    periodLength,
    lutealLength,
  });
  const canSave = !pending && Object.keys(changes).length > 0;

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!canSave) return;
    setError(null);
    setPending(true);
    try {
      const result = await saveCycleSettingsAction(changes);
      if ("error" in result) {
        setError(result.error);
        return;
      }
      toast.success("Cycle settings saved");
    } catch {
      setError("Couldn't save settings. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-7 sm:gap-8">
      <SettingsSection title="Notifications">
        <div className="divide-y divide-foreground/7 rounded-3xl bg-muted">
          <div className="flex min-h-15 items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <Label
                htmlFor="mood-check-ins"
                className="text-[0.9375rem] font-semibold"
              >
                Mood notifications
              </Label>
              <p
                id="mood-check-ins-hint"
                className="text-[0.8125rem]/snug text-muted-foreground"
              >
                Get up to three reminders a day until you log your mood.
              </p>
            </div>
            <Switch
              id="mood-check-ins"
              aria-describedby="mood-check-ins-hint"
              checked={moodCheckInsEnabled}
              onCheckedChange={setMoodCheckInsEnabled}
              disabled={pending}
            />
          </div>
          <div className="flex min-h-15 items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <Label
                htmlFor="period-check-ins"
                className="text-[0.9375rem] font-semibold"
              >
                Period notifications
              </Label>
              <p
                id="period-check-ins-hint"
                className="text-[0.8125rem]/snug text-muted-foreground"
              >
                From day four, get a daily reminder to log your flow or mark
                your period as ended.
              </p>
            </div>
            <Switch
              id="period-check-ins"
              aria-describedby="period-check-ins-hint"
              checked={periodCheckInsEnabled}
              onCheckedChange={setPeriodCheckInsEnabled}
              disabled={pending}
            />
          </div>
        </div>
      </SettingsSection>
      <SettingsSection
        title="Typical lengths"
        description="We use these lengths until you log two complete cycles. Your luteal phase length helps estimate ovulation."
      >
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
              disabled={pending}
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
              disabled={pending}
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
              disabled={pending}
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
      </SettingsSection>
      <div className="flex flex-col gap-2">
        <InlineError message={error} />
        <Button
          type="submit"
          size="lg"
          className="h-12 sm:self-end md:h-11"
          disabled={!canSave}
        >
          {pending ? <Spinner data-icon="inline-start" /> : null}
          Save settings
        </Button>
      </div>
    </form>
  );
}
