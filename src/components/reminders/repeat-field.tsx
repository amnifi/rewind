"use client";

import { Autocomplete } from "@base-ui/react/autocomplete";
import { format } from "date-fns";
import {
  ArrowLeftIcon,
  BookOpenCheckIcon,
  CalendarDaysIcon,
  CheckIcon,
  PlusIcon,
  RepeatIcon,
  SlidersHorizontalIcon,
  XIcon,
} from "lucide-react";
import { Fragment, useState } from "react";
import { ChoiceSelect } from "@/components/app/choice-select";
import { InlineError } from "@/components/app/inline-error";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Toggle } from "@/components/ui/toggle";
import { useDateFormat } from "@/components/use-date-format";
import {
  describeRepeat,
  NTH_NAMES,
  parseRepeat,
  type Repeat,
  type RepeatUnit,
  type ReviewSet,
  WEEKDAY_FULL_NAMES,
} from "@/lib/reminder-repeat";
import { cn } from "@/lib/utils";
import { NumberInput } from "./number-input";
import { useReviewSettings } from "./use-review-settings";

/** "every 2 weeks on Mon" with a capital, for labels. */
function sentence(repeat: Repeat) {
  const text = describeRepeat(repeat);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Where `start` falls in its month: 1 to 4, or -1 for a fifth (the last). */
function nthOf(start: Date) {
  const n = Math.ceil(start.getDate() / 7);
  return n > 4 ? -1 : n;
}

/**
 * Outlook's quick choices for a series starting at `start`: daily, weekdays,
 * weekly and every other week on its day, monthly on its date or on its
 * "first Monday", yearly.
 */
function presetsFor(start: Date): Repeat[] {
  const day = start.getDay();
  return [
    { kind: "interval", every: 1, unit: "day" },
    { kind: "interval", every: 2, unit: "day" },
    { kind: "weekdays", days: [1, 2, 3, 4, 5] },
    { kind: "weekdays", days: [day] },
    { kind: "weekdays", days: [day], every: 2 },
    { kind: "monthdays", days: [start.getDate()] },
    { kind: "nthweekday", nth: nthOf(start), day },
    { kind: "interval", every: 1, unit: "year" },
  ];
}

/** The user's own review gaps first, then their review sets. */
export function reviewSetsWith(days: number[], own: ReviewSet[]): ReviewSet[] {
  const seen = new Set([days.join()]);
  const sets: ReviewSet[] = [{ name: "", days }];
  for (const set of own) {
    if (seen.has(set.days.join())) continue;
    seen.add(set.days.join());
    sets.push(set);
  }
  return sets;
}

/** "1d, 4d, 14d, 30d". */
function gapsText(days: number[]) {
  return days.map((day) => `${day}d`).join(", ");
}

type Choice = { text: string; label: string; group?: string };

/**
 * The Repeat field: type a rule ("every 2 weeks on Mon"), pick one from the
 * list under it, or build one in "Custom", like Outlook's recurrence.
 */
export function RepeatField({
  id,
  value,
  onChange,
  start,
  invalid,
  describedBy,
}: {
  id: string;
  value: string;
  onChange: (text: string) => void;
  /** The series' first time; the choices follow its day and date. */
  start: Date;
  invalid: boolean;
  describedBy?: string;
}) {
  const f = useDateFormat();
  const { reviewDays, reviewSets } = useReviewSettings();
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState(false);
  const query = value.trim().toLowerCase();
  const current = value.trim() ? parseRepeat(value) : null;
  const choices: Choice[] = [
    { text: "", label: "Doesn't repeat" },
    ...presetsFor(start).map((rule) => ({
      text: describeRepeat(rule),
      label:
        rule.kind === "interval" && rule.unit === "year"
          ? `Every year on ${format(start, f.dayMonth)}`
          : sentence(rule),
    })),
    ...reviewSetsWith(reviewDays, reviewSets).map((set) => ({
      text: describeRepeat({ kind: "spaced", days: set.days }),
      label: `${set.name ? `${set.name}: r` : "R"}eview after ${gapsText(set.days)}`,
      group: "Review intervals",
    })),
  ];
  // Typing narrows the list; a full rule that isn't one of them stays as typed.
  const shown =
    query && !current
      ? choices.filter((c) => c.text && c.label.toLowerCase().includes(query))
      : choices;

  return (
    <>
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <RepeatIcon
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Autocomplete.Root
            items={shown}
            mode="none"
            openOnInputClick
            open={open}
            onOpenChange={setOpen}
            value={value}
            onValueChange={(next, details) => {
              // Esc on a closed list would clear the rule; keep it.
              if (details.reason === "escape-key") details.cancel();
              else onChange(next);
            }}
            itemToStringValue={(choice) => choice.text}
          >
            <Autocomplete.Input
              id={id}
              name="repeat"
              autoComplete="off"
              spellCheck={false}
              placeholder="Doesn't repeat"
              onFocus={() => setOpen(true)}
              aria-invalid={invalid || undefined}
              aria-describedby={describedBy}
              render={<Input className="h-10 pl-9 text-base sm:text-sm" />}
            />
            <Autocomplete.Portal>
              <Autocomplete.Positioner
                sideOffset={4}
                align="start"
                className="isolate z-50"
              >
                <Autocomplete.Popup
                  aria-label="Repeat choices"
                  className="max-h-[min(16rem,var(--available-height))] w-(--anchor-width) overflow-y-auto overscroll-contain rounded-2xl bg-popover p-1.5 text-popover-foreground shadow-float ring-1 ring-border outline-none data-empty:hidden"
                >
                  <Autocomplete.List>
                    {(choice: Choice, index: number) => {
                      const selected =
                        choice.text === ""
                          ? !value.trim()
                          : JSON.stringify(parseRepeat(choice.text)) ===
                            JSON.stringify(current);
                      const heading =
                        choice.group && choice.group !== shown[index - 1]?.group
                          ? choice.group
                          : null;
                      return (
                        <Fragment key={choice.text || "none"}>
                          {heading ? (
                            <div
                              role="presentation"
                              className="px-2 pt-2 pb-1 text-[11px] font-extrabold tracking-wide text-muted-foreground uppercase"
                            >
                              {heading}
                            </div>
                          ) : null}
                          <Autocomplete.Item
                            value={choice}
                            className="flex h-10 cursor-default items-center gap-2 rounded-lg px-2 text-sm outline-none select-none data-highlighted:bg-muted md:h-8"
                          >
                            <span className="min-w-0 flex-1 truncate tabular-nums">
                              {choice.label}
                            </span>
                            {selected ? (
                              <>
                                <CheckIcon
                                  aria-hidden="true"
                                  className="size-4 shrink-0 text-primary"
                                />
                                <span className="sr-only">Selected</span>
                              </>
                            ) : null}
                          </Autocomplete.Item>
                        </Fragment>
                      );
                    }}
                  </Autocomplete.List>
                </Autocomplete.Popup>
              </Autocomplete.Positioner>
            </Autocomplete.Portal>
          </Autocomplete.Root>
        </div>
        <Button
          type="button"
          variant="outline"
          className="h-10 shrink-0"
          onClick={() => setCustom(true)}
        >
          <SlidersHorizontalIcon data-icon="inline-start" />
          Custom
        </Button>
      </div>
      <Dialog open={custom} onOpenChange={setCustom}>
        <DialogContent className="rounded-2xl">
          {custom ? (
            <CustomRepeat
              start={start}
              initial={current}
              onCancel={() => setCustom(false)}
              onSave={(rule) => {
                onChange(describeRepeat(rule));
                setCustom(false);
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

type Draft = {
  /** On a calendar rule, or spaced review days. */
  mode: "rule" | "spaced";
  /** Spaced: days after the first time. */
  gaps: number[];
  every: number;
  unit: RepeatUnit;
  /** Weekly: the days, 0 is Sunday. */
  days: number[];
  /** Monthly: on a date, or on the "first Monday". */
  monthBy: "date" | "weekday";
  date: number;
  nth: number;
  weekday: number;
};

function draftOf(rule: Repeat | null, start: Date): Draft {
  const base: Draft = {
    mode: "rule",
    gaps: [1, 4, 14, 30],
    every: 1,
    unit: "week",
    days: [start.getDay()],
    monthBy: "date",
    date: start.getDate(),
    nth: nthOf(start),
    weekday: start.getDay(),
  };
  if (!rule) return base;
  if (rule.kind === "spaced")
    return { ...base, mode: "spaced", gaps: rule.days };
  if (rule.kind === "interval") {
    return { ...base, every: rule.every, unit: rule.unit };
  }
  if (rule.kind === "weekdays") {
    return { ...base, unit: "week", every: rule.every ?? 1, days: rule.days };
  }
  if (rule.kind === "monthdays") {
    return {
      ...base,
      unit: "month",
      every: rule.every ?? 1,
      date: rule.days[0] ?? base.date,
    };
  }
  return {
    ...base,
    unit: "month",
    every: rule.every ?? 1,
    monthBy: "weekday",
    nth: rule.nth,
    weekday: rule.day,
  };
}

const MAX_EVERY: Record<RepeatUnit, number> = {
  day: 365,
  week: 52,
  month: 12,
  year: 10,
};

/** The rule the form describes, in its simplest shape. */
function ruleOf(draft: Draft, start: Date): Repeat {
  if (draft.mode === "spaced") {
    const days = [...new Set(draft.gaps)].sort((a, b) => a - b);
    return { kind: "spaced", days: days.length ? days : [1] };
  }
  const every = Math.min(Math.max(draft.every, 1), MAX_EVERY[draft.unit]);
  const times = every > 1 ? { every } : {};
  if (draft.unit === "week") {
    const days = draft.days.length ? draft.days : [start.getDay()];
    if (days.length === 1 && days[0] === start.getDay()) {
      return { kind: "interval", every, unit: "week" };
    }
    return { kind: "weekdays", days: [...days].sort(), ...times };
  }
  if (draft.unit === "month") {
    if (draft.monthBy === "weekday") {
      return {
        kind: "nthweekday",
        nth: draft.nth,
        day: draft.weekday,
        ...times,
      };
    }
    if (draft.date === start.getDate()) {
      return { kind: "interval", every, unit: "month" };
    }
    return { kind: "monthdays", days: [draft.date], ...times };
  }
  return { kind: "interval", every, unit: draft.unit };
}

const UNIT_LABELS: Record<RepeatUnit, [string, string]> = {
  day: ["day", "days"],
  week: ["week", "weeks"],
  month: ["month", "months"],
  year: ["year", "years"],
};

/** Outlook's "Repeat" form: every N units, on which days, and a summary. */
function CustomRepeat({
  start,
  initial,
  onCancel,
  onSave,
}: {
  start: Date;
  initial: Repeat | null;
  onCancel: () => void;
  onSave: (rule: Repeat) => void;
}) {
  const f = useDateFormat();
  const [draft, setDraft] = useState(() => draftOf(initial, start));
  const rule = ruleOf(draft, start);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        // The Repeat field's own form must not submit too.
        event.stopPropagation();
        onSave(rule);
      }}
      className="flex flex-col gap-4"
    >
      <DialogHeader>
        <DialogTitle>Repeat</DialogTitle>
        <DialogDescription className="tabular-nums">
          Starting {format(start, f.longDay)}.
        </DialogDescription>
      </DialogHeader>
      <CustomRepeatFields
        draft={draft}
        onChange={(change) => setDraft({ ...draft, ...change })}
        start={start}
      />
      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          className="h-10 md:h-9"
          onClick={onCancel}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          className="h-10 md:h-9"
          disabled={draft.mode === "spaced" && draft.gaps.length === 0}
        >
          Save
        </Button>
      </DialogFooter>
    </form>
  );
}

/** The custom rule's fields and the summary of what they make. */
function CustomRepeatFields({
  draft,
  onChange: set,
  start,
  rulesOnly = false,
}: {
  draft: Draft;
  onChange: (change: Partial<Draft>) => void;
  start: Date;
  /** Leaves out the switch to review intervals. */
  rulesOnly?: boolean;
}) {
  const f = useDateFormat();
  const rule = ruleOf(draft, start);
  const plural = draft.every !== 1;
  const [gap, setGap] = useState("");
  const [gapError, setGapError] = useState<string | null>(null);

  function addGap() {
    const day = Math.round(Number(gap));
    if (!(day >= 1 && day <= 3650)) {
      setGapError("Use a whole number of days from 1 to 3650.");
      return;
    }
    if (draft.gaps.includes(day)) {
      setGapError(`${day} days is already there.`);
      return;
    }
    set({ gaps: [...draft.gaps, day].sort((a, b) => a - b) });
    setGap("");
  }

  return (
    <>
      {rulesOnly ? null : (
        <div className="grid grid-cols-2 gap-1 rounded-full bg-muted p-1">
          {(
            [
              ["rule", "Repeats"],
              ["spaced", "Review intervals"],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              aria-pressed={draft.mode === mode}
              onClick={() => set({ mode })}
              className="h-9 rounded-full text-sm font-semibold text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-xs aria-pressed:ring-1 aria-pressed:ring-border md:h-8"
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {draft.mode === "spaced" ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor="repeat-gap">Review after</Label>
          <div className="flex flex-wrap gap-2">
            {draft.gaps.map((day) => (
              <span
                key={day}
                className="flex h-8 animate-pop items-center gap-1 rounded-full bg-primary/10 pr-1 pl-3 text-xs font-bold text-primary tabular-nums"
              >
                {day}d
                <button
                  type="button"
                  aria-label={`Remove ${day} days`}
                  onClick={() =>
                    set({ gaps: draft.gaps.filter((d) => d !== day) })
                  }
                  className="grid size-6 place-items-center rounded-full outline-none hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring/40"
                >
                  <XIcon className="size-3.5" />
                </button>
              </span>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <Input
              id="repeat-gap"
              name="gap"
              autoComplete="off"
              type="number"
              inputMode="numeric"
              min={1}
              max={3650}
              placeholder="60"
              value={gap}
              onChange={(event) => {
                setGap(event.target.value);
                setGapError(null);
              }}
              aria-invalid={gapError ? true : undefined}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  addGap();
                }
              }}
              className="h-10 w-24 text-base sm:text-sm"
            />
            <span className="text-sm text-muted-foreground">days</span>
            <Button
              type="button"
              variant="outline"
              className="h-10 md:h-9"
              disabled={!gap}
              onClick={addGap}
            >
              <PlusIcon data-icon="inline-start" />
              Add
            </Button>
          </div>
          <InlineError message={gapError} className="text-xs" />
        </div>
      ) : null}
      {draft.mode === "rule" ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor="repeat-every">Repeat every</Label>
          <div className="flex items-center gap-2">
            <NumberInput
              id="repeat-every"
              name="every"
              autoComplete="off"
              min={1}
              max={MAX_EVERY[draft.unit]}
              value={Math.min(draft.every, MAX_EVERY[draft.unit])}
              onValueChange={(every) => set({ every })}
              className="h-10 w-20 text-base sm:text-sm"
            />
            <ChoiceSelect
              aria-label="Unit"
              value={draft.unit}
              onChange={(unit) => set({ unit })}
              options={(Object.keys(UNIT_LABELS) as RepeatUnit[]).map(
                (unit) => ({
                  value: unit,
                  label: UNIT_LABELS[unit][plural ? 1 : 0],
                }),
              )}
              className="flex-1"
            />
          </div>
        </div>
      ) : null}
      {draft.mode === "rule" && draft.unit === "week" ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">On</legend>
          <div className="grid grid-cols-7 gap-1">
            {WEEKDAY_FULL_NAMES.map((name, day) => (
              <Toggle
                key={name}
                aria-label={name}
                pressed={draft.days.includes(day)}
                onPressedChange={(pressed) =>
                  set({
                    days: pressed
                      ? [...draft.days, day]
                      : draft.days.filter((d) => d !== day),
                  })
                }
                variant="outline"
                className="aspect-square h-auto min-h-10 min-w-0 rounded-full px-0 font-bold data-pressed:border-primary data-pressed:bg-primary data-pressed:text-primary-foreground md:min-h-9"
              >
                {name.charAt(0)}
              </Toggle>
            ))}
          </div>
        </fieldset>
      ) : null}
      {draft.mode === "rule" && draft.unit === "month" ? (
        <RadioGroup
          value={draft.monthBy}
          onValueChange={(value) => set({ monthBy: value as Draft["monthBy"] })}
          aria-label="On"
          className="gap-3"
        >
          <div className="flex items-center gap-3">
            <Label className="flex min-h-10 cursor-pointer items-center gap-3 text-sm font-normal">
              <RadioGroupItem value="date" />
              On day
            </Label>
            <NumberInput
              name="day-of-month"
              autoComplete="off"
              aria-label="Day of the month"
              min={1}
              max={31}
              value={draft.date}
              onFocus={() => set({ monthBy: "date" })}
              onValueChange={(date) => set({ date, monthBy: "date" })}
              className="h-10 w-20 text-base sm:text-sm"
            />
          </div>
          <div className="flex items-center gap-3">
            <Label className="flex min-h-10 cursor-pointer items-center gap-3 text-sm font-normal">
              <RadioGroupItem value="weekday" />
              On the
            </Label>
            <ChoiceSelect
              aria-label="Which one"
              value={String(draft.nth)}
              onChange={(nth) => set({ nth: Number(nth), monthBy: "weekday" })}
              options={[1, 2, 3, 4, -1].map((n) => ({
                value: String(n),
                label: NTH_NAMES[n],
              }))}
              className="flex-1"
            />
            <ChoiceSelect
              aria-label="Weekday"
              value={String(draft.weekday)}
              onChange={(day) =>
                set({ weekday: Number(day), monthBy: "weekday" })
              }
              options={WEEKDAY_FULL_NAMES.map((name, day) => ({
                value: String(day),
                label: name,
              }))}
              className="flex-1"
            />
          </div>
        </RadioGroup>
      ) : null}
      {draft.mode === "rule" && draft.unit === "year" ? (
        <p className="text-sm text-muted-foreground tabular-nums">
          On {format(start, f.dayMonth)}
        </p>
      ) : null}
      <p className="flex items-start gap-2 rounded-xl border border-l-4 border-l-primary px-3 py-2.5 text-sm font-medium">
        <RepeatIcon
          aria-hidden="true"
          className="mt-0.5 size-4 shrink-0 text-primary"
        />
        <span className="tabular-nums">
          {rule.kind === "spaced"
            ? `Occurs ${format(start, f.dayMonth)}, then ${describeRepeat(rule)}, ${rule.days.length + 1} times in all.`
            : `Occurs ${
                rule.kind === "interval" && rule.unit === "year"
                  ? `${describeRepeat(rule)} on ${format(start, f.dayMonth)}`
                  : describeRepeat(rule)
              }.`}
        </span>
      </p>
    </>
  );
}

type RepeatChoice =
  "none" | "daily" | "weekly" | "monthly" | "revise" | "custom";

const REPEAT_CHOICES: {
  value: RepeatChoice;
  label: string;
  hint: string;
  Icon: typeof RepeatIcon;
}[] = [
  {
    value: "none",
    label: "Does not repeat",
    hint: "Once, on your chosen date",
    Icon: CalendarDaysIcon,
  },
  {
    value: "daily",
    label: "Every day",
    hint: "At the same time, every day",
    Icon: RepeatIcon,
  },
  {
    value: "weekly",
    label: "Every week",
    hint: "On the same day each week",
    Icon: RepeatIcon,
  },
  {
    value: "monthly",
    label: "Every month",
    hint: "On the same date each month",
    Icon: RepeatIcon,
  },
  {
    value: "revise",
    label: "Spaced review",
    hint: "Spaced reviews after your review intervals, then done",
    Icon: BookOpenCheckIcon,
  },
  {
    value: "custom",
    label: "Custom repeat",
    hint: "Choose your own spacing, days and dates",
    Icon: SlidersHorizontalIcon,
  },
];

const PLAIN_RULES: Record<"daily" | "weekly" | "monthly", Repeat> = {
  daily: { kind: "interval", every: 1, unit: "day" },
  weekly: { kind: "interval", every: 1, unit: "week" },
  monthly: { kind: "interval", every: 1, unit: "month" },
};

/** Which of the plain choices a rule is, for a series starting at `start`. */
function choiceOf(
  rule: Repeat | null,
  start: Date,
  sets: ReviewSet[],
): RepeatChoice {
  if (!rule) return "none";
  if (
    rule.kind === "spaced" &&
    sets.some((set) => set.days.join() === rule.days.join())
  ) {
    return "revise";
  }
  if (rule.kind === "interval" && rule.every === 1) {
    if (rule.unit === "day") return "daily";
    if (rule.unit === "week") return "weekly";
    if (rule.unit === "month") return "monthly";
  }
  if (
    rule.kind === "weekdays" &&
    !rule.every &&
    rule.days.length === 1 &&
    rule.days[0] === start.getDay()
  ) {
    return "weekly";
  }
  if (
    rule.kind === "monthdays" &&
    !rule.every &&
    rule.days.length === 1 &&
    rule.days[0] === start.getDate()
  ) {
    return "monthly";
  }
  return "custom";
}

/**
 * The reminder panel's Repeat settings: the plain choices, and Custom for
 * everything else a series can do. Hands back the rule as its text, which is
 * what the form keeps. A spaced series from before keeps its own fields.
 */
export function RepeatChooser({
  value,
  start,
  onBack,
  onApply,
}: {
  value: string;
  start: Date;
  onBack: () => void;
  onApply: (text: string) => void;
}) {
  const { reviewDays, reviewSets } = useReviewSettings();
  // The days in use first, named after their set when one matches.
  const sets = reviewSetsWith(reviewDays, reviewSets).map((set) =>
    set.name
      ? set
      : {
          name:
            reviewSets.find((own) => own.days.join() === set.days.join())
              ?.name ?? "Your intervals",
          days: set.days,
        },
  );
  const initial = value.trim() ? parseRepeat(value) : null;
  const [choice, setChoice] = useState(() => choiceOf(initial, start, sets));
  const [reviseDays, setReviseDays] = useState(() =>
    initial?.kind === "spaced" &&
    sets.some((set) => set.days.join() === initial.days.join())
      ? initial.days
      : reviewDays,
  );
  const [draft, setDraft] = useState(() => draftOf(initial, start));

  function apply() {
    if (choice === "none") onApply("");
    else if (choice === "revise") {
      onApply(describeRepeat({ kind: "spaced", days: reviseDays }));
    } else if (choice === "custom")
      onApply(describeRepeat(ruleOf(draft, start)));
    else onApply(describeRepeat(PLAIN_RULES[choice]));
  }

  return (
    <div className="flex flex-col gap-4">
      <Button
        type="button"
        variant="ghost"
        className="h-11 self-start text-primary hover:text-primary"
        onClick={onBack}
      >
        <ArrowLeftIcon data-icon="inline-start" />
        Back to revision
      </Button>
      <RadioGroup
        value={choice}
        onValueChange={(next) => setChoice(next as RepeatChoice)}
        aria-label="Repeat"
        className="gap-2.5"
      >
        {REPEAT_CHOICES.map(({ value: option, label, Icon, ...choice }) => {
          const hint =
            option === "revise"
              ? `Reviews after ${gapsText(reviseDays)}, then done`
              : choice.hint;
          return (
            <Label
              key={option}
              className="flex min-h-16 cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3 transition-colors hover:bg-muted/60 has-data-checked:border-primary"
            >
              <Icon
                aria-hidden="true"
                className="size-5 shrink-0 text-primary"
              />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-sm font-bold">{label}</span>
                <span className="text-xs font-normal text-muted-foreground">
                  {hint}
                </span>
              </span>
              <RadioGroupItem value={option} />
            </Label>
          );
        })}
      </RadioGroup>
      {choice === "revise" && sets.length > 1 ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-bold">Review set</legend>
          <div className="flex flex-wrap gap-2">
            {sets.map((set) => {
              const picked = set.days.join() === reviseDays.join();
              return (
                <button
                  key={set.days.join()}
                  type="button"
                  aria-pressed={picked}
                  aria-label={`${set.name}, after ${set.days.join(", ")} days`}
                  onClick={() => setReviseDays(set.days)}
                  className={cn(
                    "pressable flex min-h-11 max-w-full min-w-0 flex-wrap items-center gap-x-1.5 rounded-3xl border px-3.5 py-1.5 text-left text-xs tabular-nums outline-none focus-visible:ring-3 focus-visible:ring-ring/40 sm:min-h-10",
                    picked
                      ? "border-primary bg-primary/10 text-primary ring-1 ring-primary"
                      : "bg-background text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  {picked ? <CheckIcon className="size-3.5 shrink-0" /> : null}
                  <span className="truncate font-bold">{set.name}</span>
                  <span className="min-w-0 font-semibold break-words opacity-75">
                    {set.days.join(" · ")}
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>
      ) : null}
      {choice === "custom" ? (
        <CustomRepeatFields
          draft={draft}
          onChange={(change) => setDraft({ ...draft, ...change })}
          start={start}
          rulesOnly={draft.mode !== "spaced"}
        />
      ) : null}
      <p className="text-xs/relaxed text-muted-foreground">
        Repeats keep the same revision time. You can change one occurrence or
        the whole series.
      </p>
      <Button
        type="button"
        size="lg"
        disabled={
          choice === "custom" &&
          draft.mode === "spaced" &&
          draft.gaps.length === 0
        }
        onClick={apply}
      >
        Use this repeat
      </Button>
    </div>
  );
}
