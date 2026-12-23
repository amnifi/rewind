"use client";

import { format, isSameDay } from "date-fns";
import {
  BellIcon,
  CalendarDaysIcon,
  CheckIcon,
  HistoryIcon,
  RepeatIcon,
  XIcon,
} from "lucide-react";
import { useId, useRef, useState, useTransition } from "react";
import { createReminder } from "@/app/app/reminders/actions";
import { failureText, InlineError } from "@/components/app/inline-error";
import { CategoryDot } from "@/components/categories/category-picker";
import { useAllCategories } from "@/components/categories/category-store";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useDateFormat } from "@/components/use-date-format";
import { useFinePointer } from "@/hooks/use-fine-pointer";
import { useNow } from "@/hooks/use-now";
import type { Category } from "@/lib/category";
import {
  describeRepeat,
  type Repeat,
  reviewDaysSchema,
} from "@/lib/reminder-repeat";
import { cn } from "@/lib/utils";
import { offerPush } from "./ensure-push";
import { browserTimeZone, formatDue, parseReminder } from "./parse";
import { reviewSetsWith } from "./repeat-field";
import { useReviewSettings } from "./use-review-settings";

type Mode = "once" | "spaced";

/** "4 weeks", "10 days", "3 months": how long spaced reviews run. */
function spanOf(days: number) {
  if (days < 14) return `${days} day${days === 1 ? "" : "s"}`;
  if (days < 60) return `${Math.round(days / 7)} weeks`;
  return `${Math.round(days / 30)} months`;
}

/** "1, 3, 7, 30" as rising review days, or null when it isn't valid. */
function daysOf(text: string): number[] | null {
  const days = [...new Set(text.match(/\d+/g)?.map(Number) ?? [])].sort(
    (a, b) => a - b,
  );
  return reviewDaysSchema.safeParse(days).success && days.length > 0
    ? days
    : null;
}

/**
 * New revision: "call mom tomorrow 5pm" becomes "call mom" at 17:00
 * tomorrow, shown as a chip before saving. Then categories and how to
 * remember it: as typed (once, or the repeat typed), or spaced reviews after
 * the user's review days. In the Create sheet.
 */
export function QuickAdd({
  className,
  autoFocus = false,
  onAdded,
}: {
  className?: string;
  autoFocus?: boolean;
  /** After a save; the Create sheet closes. Otherwise the cursor stays for
   * the next one. */
  onAdded?: () => void;
}) {
  const f = useDateFormat();
  const finePointer = useFinePointer();
  const errorId = useId();
  const hintId = useId();
  const [text, setText] = useState("");
  const [dropDate, setDropDate] = useState(false);
  const [mode, setMode] = useState<Mode>("once");
  const [picked, setPicked] = useState<Category[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  // What's in the box now, read after an await.
  const latest = useRef("");
  const categories = useAllCategories(true);
  const { reviewDays: defaultDays, reviewSets } = useReviewSettings();
  // The review set picked here; null follows the user's default days.
  const [setDays, setSetDays] = useState<number[] | null>(null);
  const [custom, setCustom] = useState<string | null>(null);
  const customDays = custom === null ? null : daysOf(custom);
  const reviewDays =
    custom !== null ? (customDays ?? defaultDays) : (setDays ?? defaultDays);
  // The default days first (named after their set when one matches), then
  // the user's other sets.
  const sets = reviewSetsWith(defaultDays, reviewSets).map((set) => ({
    name:
      set.name ||
      reviewSets.find((own) => own.days.join() === set.days.join())?.name ||
      "Your days",
    days: set.days,
  }));
  const parsed = text.trim() ? parseReminder(text) : null;
  const due = dropDate ? null : (parsed?.dueAt ?? null);
  const typedRepeat = due ? (parsed?.repeat ?? null) : null;
  const spaced = mode === "spaced";
  const now = useNow();

  function submit() {
    if (!parsed) return;
    if (spaced && custom !== null && !customDays) {
      setError("Type the review days as numbers, like 1, 3, 7, 30.");
      return;
    }
    const title = dropDate ? text.trim() : parsed.title;
    const sent = text;
    // Spaced reviews start at the time typed, or now: just learnt.
    let dueAt = due;
    if (spaced && !dueAt) {
      dueAt = new Date();
      dueAt.setSeconds(0, 0);
    }
    const repeat: Repeat | null = spaced
      ? { kind: "spaced", days: reviewDays }
      : typedRepeat;
    setError(null);
    startTransition(async () => {
      try {
        await createReminder({
          title,
          dueAt: dueAt?.toISOString() ?? null,
          remind: true,
          repeat,
          timeZone: browserTimeZone(),
          ...(picked.length ? { categoryIds: picked.map((c) => c.id) } : {}),
        });
      } catch (error) {
        setError(failureText("Couldn't add the revision", error));
        input.current?.focus();
        return;
      }
      // Something typed while saving is the next reminder: keep it, and
      // keep the box open for it.
      const typedMore = latest.current !== sent;
      setText((current) => (current === sent ? "" : current));
      setDropDate(false);
      // The next revision starts from the defaults again.
      setMode("once");
      setPicked([]);
      setSetDays(null);
      setCustom(null);
      if (dueAt) void offerPush();
      if (onAdded && !typedMore) onAdded();
      else input.current?.focus();
    });
  }

  const togglePick = (category: Category) =>
    setPicked((current) =>
      current.some((c) => c.id === category.id)
        ? current.filter((c) => c.id !== category.id)
        : [...current, category],
    );

  const lastDay = reviewDays.at(-1) ?? 0;
  const choices: {
    value: Mode;
    label: string;
    detail: string;
    Icon: typeof BellIcon;
  }[] = [
    {
      value: "spaced",
      label: "Spaced review",
      detail: `${reviewDays.length + 1} reviews over ${spanOf(lastDay)}`,
      Icon: HistoryIcon,
    },
    {
      value: "once",
      label: typedRepeat ? "As typed" : "Just once",
      detail: typedRepeat ? describeRepeat(typedRepeat) : "One reminder",
      Icon: typedRepeat ? RepeatIcon : BellIcon,
    },
  ];

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className={cn("flex flex-col", className)}
    >
      <label
        htmlFor={`${hintId}-what`}
        className="mx-1 mb-1.5 text-[0.8125rem] font-semibold text-muted-foreground"
      >
        What and when
      </label>
      <div className="rounded-[1.25rem] bg-muted px-4 py-3.5 transition-shadow duration-(--motion-fast) focus-within:ring-2 focus-within:ring-primary focus-within:ring-inset">
        <input
          ref={input}
          id={`${hintId}-what`}
          value={text}
          onChange={(event) => {
            latest.current = event.target.value;
            setText(event.target.value);
            setDropDate(false);
          }}
          // biome-ignore lint/a11y/noAutofocus: the "New reminder" shortcut opens here to type
          autoFocus={autoFocus && finePointer}
          name="revision"
          autoComplete="off"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${hintId} ${errorId}` : hintId}
          placeholder="Water plants every 2 days 8am"
          enterKeyHint="done"
          className="h-8 w-full bg-transparent text-lg font-semibold outline-none placeholder:font-medium placeholder:text-muted-foreground/70"
        />
        {parsed && (parsed.dueAt || dropDate) && now ? (
          <div className="mt-3 flex animate-fade flex-wrap items-center gap-1.5">
            {due ? (
              <span className="flex h-7 min-w-0 items-center gap-1.5 rounded-full bg-primary pr-0.5 pl-2.5 text-[0.8125rem] font-bold text-primary-foreground">
                <CalendarDaysIcon
                  aria-hidden="true"
                  className="size-3.5 shrink-0"
                />
                <span className="num shrink-0">{formatDue(due, now, f)}</span>
                {typedRepeat && !spaced ? (
                  <>
                    <RepeatIcon
                      aria-hidden="true"
                      className="ml-1 size-3.5 shrink-0"
                    />
                    <span className="truncate">
                      {describeRepeat(typedRepeat)}
                    </span>
                  </>
                ) : null}
                <button
                  type="button"
                  onClick={() => setDropDate(true)}
                  aria-label="Don't set a date"
                  className="grid size-6 place-items-center rounded-full outline-none hover:bg-primary-foreground/15 focus-visible:ring-2 focus-visible:ring-primary-foreground/60"
                >
                  <XIcon className="size-3.5" />
                </button>
              </span>
            ) : (
              <span className="text-xs font-semibold text-muted-foreground">
                {spaced ? "Starts now" : "No date"}
              </span>
            )}
          </div>
        ) : null}
      </div>
      <p
        id={hintId}
        className="mx-1 mt-2 text-[0.8125rem]/[1.125rem] text-muted-foreground"
      >
        Type naturally. Dates, times and repeats are picked up as you go.
      </p>
      <output className="sr-only">
        {parsed && due && now
          ? `Due ${formatDue(due, now, f)}${typedRepeat && !spaced ? `, ${describeRepeat(typedRepeat)}` : ""}`
          : ""}
      </output>

      {categories?.length ? (
        <fieldset className="mt-6 min-w-0">
          <legend className="mx-1 mb-2 text-[0.8125rem] font-semibold text-muted-foreground">
            Categories
          </legend>
          <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
            {categories.map((category) => {
              const on = picked.some((c) => c.id === category.id);
              return (
                <button
                  key={category.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => togglePick(category)}
                  className={cn(
                    "flex h-10 shrink-0 items-center gap-2 rounded-full px-3.5 text-sm font-semibold outline-none transition-colors duration-(--motion-fast) focus-visible:ring-3 focus-visible:ring-ring/40 sm:h-8",
                    on
                      ? "bg-foreground text-background"
                      : "bg-muted text-foreground hover:bg-foreground/8",
                  )}
                >
                  {on ? (
                    <CheckIcon aria-hidden="true" className="size-3.5" />
                  ) : (
                    <CategoryDot color={category.color} />
                  )}
                  <span className="max-w-40 truncate">{category.name}</span>
                </button>
              );
            })}
          </div>
        </fieldset>
      ) : null}

      <fieldset className="mt-6 min-w-0">
        <legend className="mx-1 mb-2 text-[0.8125rem] font-semibold text-muted-foreground">
          How to remember it
        </legend>
        <div className="grid grid-cols-2 gap-2.5">
          {choices.map(({ value, label, detail, Icon }) => {
            const on = mode === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={on}
                onClick={() => setMode(value)}
                className={cn(
                  "flex min-h-26 flex-col justify-between gap-3 rounded-[1.25rem] p-3.5 text-left outline-none transition-[background-color,box-shadow] duration-(--motion-fast) focus-visible:ring-3 focus-visible:ring-ring/40",
                  on
                    ? "bg-primary/10 ring-2 ring-primary ring-inset"
                    : "bg-muted hover:bg-foreground/8",
                )}
              >
                <span className="flex w-full items-center justify-between">
                  <Icon
                    aria-hidden="true"
                    className={cn("size-5.5", on && "text-primary")}
                  />
                  {on ? (
                    <span className="grid size-5.5 animate-pop place-items-center rounded-full bg-primary text-primary-foreground">
                      <CheckIcon
                        aria-hidden="true"
                        className="size-3"
                        strokeWidth={4}
                      />
                    </span>
                  ) : null}
                </span>
                <span className="min-w-0">
                  <span className="block font-bold">{label}</span>
                  <span
                    className={cn(
                      "block truncate text-[0.8125rem] font-medium",
                      on ? "text-primary" : "text-muted-foreground",
                    )}
                  >
                    {detail}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>

      {spaced ? (
        <div className="mt-3 animate-fade rounded-[1.25rem] bg-muted px-4 py-3.5">
          <span id={`${errorId}-sets`} className="text-[0.9375rem] font-bold">
            Review days
          </span>
          <fieldset
            aria-labelledby={`${errorId}-sets`}
            className="-mx-4 mt-3 flex min-w-0 gap-1.5 overflow-x-auto border-0 px-4 pb-0.5 [scrollbar-width:none]"
          >
            {sets.map((set) => {
              const on =
                custom === null && set.days.join() === reviewDays.join();
              return (
                <button
                  key={set.days.join()}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    setCustom(null);
                    setSetDays(set.days);
                  }}
                  className={cn(
                    "pressable flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[0.8125rem] font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
                    on
                      ? "bg-foreground text-background"
                      : "bg-background text-foreground hover:bg-background/70",
                  )}
                >
                  {on ? (
                    <CheckIcon aria-hidden="true" className="size-3.5" />
                  ) : null}
                  {set.name}
                </button>
              );
            })}
            <button
              type="button"
              aria-pressed={custom !== null}
              onClick={() =>
                setCustom((current) => current ?? reviewDays.join(", "))
              }
              className={cn(
                "pressable flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[0.8125rem] font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
                custom !== null
                  ? "bg-foreground text-background"
                  : "bg-background text-foreground hover:bg-background/70",
              )}
            >
              {custom !== null ? (
                <CheckIcon aria-hidden="true" className="size-3.5" />
              ) : null}
              Custom
            </button>
          </fieldset>
          {custom !== null ? (
            <label className="mt-3 flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-muted-foreground">
                Days after the first session, separated by commas
              </span>
              <input
                value={custom}
                onChange={(event) => setCustom(event.target.value)}
                inputMode="numeric"
                autoComplete="off"
                aria-invalid={!customDays}
                placeholder="1, 3, 7, 30"
                className="num h-10 rounded-xl bg-background px-3 text-sm outline-none ring-1 ring-foreground/8 focus-visible:ring-2 focus-visible:ring-primary aria-invalid:ring-destructive/60"
              />
            </label>
          ) : null}
          <ol
            aria-label="Review days after the first session"
            className="mt-3 flex flex-wrap gap-1.5"
          >
            <li className="grid h-7.5 place-items-center rounded-full bg-foreground px-2.5 text-xs font-extrabold text-background">
              {due && now && !isSameDay(due, now)
                ? format(due, "EEE d")
                : "Today"}
            </li>
            {reviewDays.map((day) => (
              <li
                key={day}
                className="num grid h-7.5 min-w-7.5 place-items-center rounded-full bg-primary px-2 text-xs font-bold text-primary-foreground"
              >
                <span className="sr-only">Day </span>
                {day}
              </li>
            ))}
          </ol>
          <p className="mt-2 text-xs text-muted-foreground">
            Days after the first session. Your default set is in Settings ›
            Revision.
          </p>
        </div>
      ) : null}

      <div id={errorId}>
        <InlineError message={error} className="mx-1 mt-3" />
      </div>

      <Button
        type="submit"
        disabled={pending || !parsed}
        className="mt-6 h-12 w-full rounded-full text-base font-bold sm:h-11"
      >
        {pending ? <Spinner /> : null}
        Add revision
      </Button>
    </form>
  );
}
