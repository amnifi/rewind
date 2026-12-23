"use client";

import {
  BookOpenCheckIcon,
  CalendarSyncIcon,
  CheckIcon,
  CopyPlusIcon,
  EllipsisIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  SlidersHorizontalIcon,
  Trash2Icon,
} from "lucide-react";
import { useId, useRef, useState, useTransition } from "react";
import { updateReminderSettings } from "@/app/app/reminders/actions";
import { failureText } from "@/components/app/inline-error";
import { setReviewSettings } from "@/components/reminders/use-review-settings";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import { REVIEW_SETS_MAX, type ReviewSet } from "@/lib/reminder-repeat";
import type { ReminderSettings } from "@/lib/reminder-settings";
import { cn } from "@/lib/utils";
import { SettingsCard, SettingsRow } from "./settings-panels";

const same = (a: number[], b: number[]) => a.join() === b.join();
const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/**
 * "1, 3, 7 21" → [1, 3, 7, 21], rising; null when any part isn't a whole
 * number of days from 1 to 3650, so "1.5" or "-3" never saves as other days.
 */
function daysIn(text: string): number[] | null {
  const parts = text.split(/[\s,]+/).filter(Boolean);
  if (parts.length === 0 || parts.length > 31) return null;
  const days: number[] = [];
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null;
    const day = Number(part);
    if (day < 1 || day > 3650) return null;
    days.push(day);
  }
  return [...new Set(days)].sort((a, b) => a - b);
}

/** 32 → "about 5 weeks": how long a schedule runs, in rough words. */
function spanOf(day: number): string {
  if (day < 14) return day === 1 ? "1 day" : `${day} days`;
  if (day < 60) return `about ${Math.round(day / 7)} weeks`;
  if (day < 365) {
    const months = Math.round(day / 30);
    return months === 1 ? "about a month" : `about ${months} months`;
  }
  const years = Math.round(day / 365);
  return years === 1 ? "about a year" : `about ${years} years`;
}

/** "6 reviews over about 5 weeks" */
function summaryOf(days: number[]): string {
  const reviews = days.length === 1 ? "1 review" : `${days.length} reviews`;
  return `${reviews} over ${spanOf(days[days.length - 1] ?? 0)}`;
}

/** Sets whose name or days hold `query`: "exam", "30" or "1 7 30". */
function matching(sets: ReviewSet[], query: string): ReviewSet[] {
  const words = query
    .toLowerCase()
    .split(/[\s,·]+/)
    .filter(Boolean);
  if (words.length === 0) return sets;
  return sets.filter((set) => {
    const name = set.name.toLowerCase();
    const days = set.days.map(String);
    return words.every((word) =>
      /^\d+$/.test(word) ? days.includes(word) : name.includes(word),
    );
  });
}

/** Past this many sets the list gets a search box. */
const SEARCH_FROM = 6;

/** A change worked out from the latest settings, so quick saves in a row don't undo each other. */
type Change = (current: ReminderSettings) => Partial<ReminderSettings>;

/** What the set dialog is doing: a new set, one being edited, or the days in use. */
type Editing =
  | { kind: "new"; days: number[] }
  | { kind: "edit"; set: ReviewSet }
  | { kind: "custom" };

/**
 * Settings › Revision: which review set (or custom days) a new revision
 * follows, the sets to switch between, and whether checking a review off
 * plans the later ones from that day. Saved to the account, so the assistant
 * and every device use them too.
 */
export function RevisionSettings({ initial }: { initial: ReminderSettings }) {
  const [settings, setSettings] = useState(initial);
  // What the screen shows right now, for changes made before a save returns.
  const latest = useRef(initial);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<{
    row: "schedule" | "follow";
    message: string;
  } | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [query, setQuery] = useState("");

  function show(next: ReminderSettings) {
    latest.current = next;
    setSettings(next);
  }

  function save(change: Partial<ReminderSettings> | Change) {
    const current = latest.current;
    const changes = typeof change === "function" ? change(current) : change;
    if (Object.keys(changes).length === 0) return;
    show({ ...current, ...changes });
    setError(null);
    startTransition(async () => {
      try {
        const saved = await updateReminderSettings(changes);
        show(saved);
        setReviewSettings(saved);
      } catch (error) {
        // Put back only what this save changed, keeping later changes.
        const undo = Object.fromEntries(
          Object.keys(changes).map((key) => [
            key,
            current[key as keyof ReminderSettings],
          ]),
        );
        show({ ...latest.current, ...undo });
        setError({
          row: "reviewFromDone" in changes ? "follow" : "schedule",
          message: failureText("Couldn't save the setting", error),
        });
      }
    });
  }

  const days = settings.reviewDays;
  const sets = settings.reviewSets;
  const active = sets.find((set) => same(set.days, days));
  const full = sets.length >= REVIEW_SETS_MAX;
  const searchable = sets.length > SEARCH_FROM;
  const shown = searchable ? matching(sets, query) : sets;

  function remove(set: ReviewSet) {
    const at = sets.findIndex((s) => sameName(s.name, set.name));
    save((current) => ({
      reviewSets: current.reviewSets.filter((s) => !sameName(s.name, set.name)),
    }));
    toast.undoable(`Deleted the ${set.name} set`, {
      // Puts back just this set, where it was, keeping changes made since.
      onUndo: () =>
        save((current) => {
          const rest = current.reviewSets;
          if (rest.some((s) => sameName(s.name, set.name))) return {};
          if (rest.length >= REVIEW_SETS_MAX) {
            toast.error(`Can't bring back ${set.name}`, {
              description: `You have ${REVIEW_SETS_MAX} sets already.`,
            });
            return {};
          }
          const reviewSets = [...rest];
          reviewSets.splice(Math.min(at, rest.length), 0, set);
          return { reviewSets };
        }),
    });
  }

  return (
    <SettingsCard>
      <SettingsRow
        icon={BookOpenCheckIcon}
        tone="violet"
        title="Review schedule"
        description="When a new revision comes back. Pick a set, or make your own."
        error={error?.row === "schedule" ? error.message : null}
        below={
          <div className="flex min-w-0 flex-col gap-4 sm:ml-10.5">
            <SchedulePreview
              name={active?.name ?? "Custom"}
              days={days}
              pending={pending}
              onEdit={() => setEditing({ kind: "custom" })}
            />
            <div className="flex flex-col gap-2">
              <p className="px-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Your review sets
              </p>
              {searchable ? (
                <InputGroup className="h-11 sm:h-10">
                  <InputGroupAddon>
                    <SearchIcon />
                  </InputGroupAddon>
                  <InputGroupInput
                    type="search"
                    name="search"
                    autoComplete="off"
                    spellCheck={false}
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search by name or day, like “exam” or “30”"
                    aria-label="Search review sets"
                    className="text-base sm:text-sm"
                  />
                </InputGroup>
              ) : null}
              {sets.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No sets yet. Make one to switch schedules in one tap.
                </p>
              ) : shown.length === 0 ? (
                <div className="flex flex-wrap items-center gap-x-2 rounded-2xl bg-background px-4 py-3 text-sm text-muted-foreground">
                  No sets match “{query.trim()}”.
                  <Button
                    type="button"
                    variant="link"
                    className="h-10 px-0 md:h-9"
                    onClick={() => setQuery("")}
                  >
                    Clear search
                  </Button>
                </div>
              ) : (
                <ScrollArea className="-m-1 [&>[data-slot=scroll-area-viewport]]:max-h-[26rem] sm:[&>[data-slot=scroll-area-viewport]]:max-h-[19.5rem]">
                  <ul className="grid gap-2 p-1 pr-4 sm:grid-cols-2">
                    {shown.map((set) => (
                      <li key={set.name} className="min-w-0">
                        <SetOption
                          set={set}
                          active={set.name === active?.name}
                          onPick={() => save({ reviewDays: set.days })}
                          onEdit={() => setEditing({ kind: "edit", set })}
                          onDuplicate={
                            full
                              ? undefined
                              : () =>
                                  setEditing({ kind: "new", days: set.days })
                          }
                          onRemove={() => remove(set)}
                        />
                      </li>
                    ))}
                  </ul>
                </ScrollArea>
              )}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  disabled={full}
                  onClick={() => setEditing({ kind: "new", days })}
                >
                  <PlusIcon data-icon="inline-start" />
                  New set
                </Button>
                {full ? (
                  <p className="text-xs text-muted-foreground">
                    Up to {REVIEW_SETS_MAX} sets; delete one to add another.
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        }
      />
      <SettingsRow
        icon={CalendarSyncIcon}
        tone="info"
        title="Follow the day you revise"
        description="On: revise a day late and every review after it moves a day too. Off: reviews stay on the dates planned when the revision was added."
        error={error?.row === "follow" ? error.message : null}
      >
        <Switch
          aria-label="Follow the day you revise"
          checked={settings.reviewFromDone}
          onCheckedChange={(checked) => save({ reviewFromDone: checked })}
        />
      </SettingsRow>
      <Dialog
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          {editing ? (
            <SetForm
              editing={editing}
              days={days}
              sets={sets}
              full={full}
              onCancel={() => setEditing(null)}
              onSave={(change) => {
                save(change);
                setEditing(null);
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </SettingsCard>
  );
}

/**
 * The schedule a new revision gets: its set's name, the days as a row of
 * steps from today, and how many reviews over how long.
 */
function SchedulePreview({
  name,
  days,
  pending,
  onEdit,
}: {
  name: string;
  days: number[];
  pending: boolean;
  onEdit: () => void;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-background p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold text-muted-foreground">
            New revisions use
          </p>
          <p className="flex items-center gap-2 text-base font-extrabold text-foreground">
            <span className="truncate">{name}</span>
            {pending ? <Spinner className="size-3.5" /> : null}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          className="h-10 shrink-0 md:h-9"
          onClick={onEdit}
        >
          <SlidersHorizontalIcon data-icon="inline-start" />
          Edit days
        </Button>
      </div>
      <ScheduleSteps days={days} />
      <p className="text-sm text-muted-foreground">
        {summaryOf(days)}, counting from the day you add it.
      </p>
    </div>
  );
}

/** Today, then a step for each review: "Today · Day 1 · Day 4 …". */
function ScheduleSteps({ days }: { days: number[] }) {
  return (
    <ol
      aria-label="Review days"
      className="flex flex-wrap items-center gap-1.5 text-xs font-bold tabular-nums"
    >
      <li className="flex h-7 items-center rounded-full bg-primary px-2.5 text-primary-foreground">
        Today
      </li>
      {days.map((day) => (
        <li
          key={day}
          className="flex h-7 animate-pop items-center rounded-full bg-primary/10 px-2.5 text-primary"
        >
          Day {day}
        </li>
      ))}
    </ol>
  );
}

/**
 * One review set to switch to: a radio-style card with its days and span,
 * and a ⋯ menu to edit, copy or delete it.
 */
function SetOption({
  set,
  active,
  onPick,
  onEdit,
  onDuplicate,
  onRemove,
}: {
  set: ReviewSet;
  active: boolean;
  onPick: () => void;
  onEdit: () => void;
  onDuplicate?: () => void;
  onRemove: () => void;
}) {
  return (
    <div
      className={cn(
        "relative rounded-2xl bg-background transition-shadow",
        active
          ? "ring-2 ring-primary"
          : "ring-1 ring-foreground/7 hover:ring-foreground/15",
      )}
    >
      <button
        type="button"
        aria-pressed={active}
        onClick={onPick}
        className="pressable flex w-full min-w-0 items-start gap-3 rounded-2xl py-3 pr-14 pl-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
      >
        <span
          aria-hidden
          className={cn(
            "mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2",
            active
              ? "border-primary bg-primary text-primary-foreground"
              : "border-input",
          )}
        >
          {active ? <CheckIcon className="size-3" strokeWidth={3} /> : null}
        </span>
        <span className="flex min-w-0 flex-col gap-0.5">
          <span
            className={cn(
              "truncate text-sm font-bold",
              active ? "text-primary" : "text-foreground",
            )}
          >
            {set.name}
          </span>
          <span className="text-xs text-muted-foreground">
            {summaryOf(set.days)}
          </span>
          <span className="num text-xs font-semibold text-muted-foreground">
            Days {set.days.join(" · ")}
          </span>
        </span>
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`More for the ${set.name} set`}
              title="More"
              className="absolute top-2 right-2 size-10 md:size-9"
            />
          }
        >
          <EllipsisIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem onClick={onEdit}>
            <PencilIcon />
            Edit
          </DropdownMenuItem>
          {onDuplicate ? (
            <DropdownMenuItem onClick={onDuplicate}>
              <CopyPlusIcon />
              Make a copy
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={onRemove}>
            <Trash2Icon />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

/**
 * Name and days for a new or edited set, or the days in use (with an
 * optional name to keep them as a set), with a live preview.
 */
function SetForm({
  editing,
  days,
  sets,
  full,
  onCancel,
  onSave,
}: {
  editing: Editing;
  days: number[];
  sets: ReviewSet[];
  full: boolean;
  onCancel: () => void;
  onSave: (change: Change) => void;
}) {
  const id = useId();
  const daysRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const [tried, setTried] = useState(false);
  const startDays =
    editing.kind === "edit"
      ? editing.set.days
      : editing.kind === "new"
        ? editing.days
        : days;
  const [name, setName] = useState(
    editing.kind === "edit" ? editing.set.name : "",
  );
  const [daysText, setDaysText] = useState(startDays.join(", "));

  const trimmed = name.trim();
  const parsed = daysIn(daysText);
  // Sets are told apart by name: a save that returns swaps every object.
  const original = editing.kind === "edit" ? editing.set.name : null;
  const isOriginal = (set: ReviewSet) =>
    original !== null && sameName(set.name, original);
  const clashIn = (list: ReviewSet[]) =>
    trimmed
      ? list.find((set) => !isOriginal(set) && sameName(set.name, trimmed))
      : undefined;
  const clash = clashIn(sets);
  // A new set with a taken name replaces it, as before; a rename can't.
  const nameError =
    editing.kind === "edit" && clash
      ? `You already have a set called ${clash.name}.`
      : null;
  const needsName = editing.kind !== "custom";
  const missingName = needsName && trimmed === "";
  const canSave = parsed !== null && !nameError && !missingName;
  const daysInvalid = parsed === null && (tried || daysText.trim() !== "");
  const nameProblem =
    nameError ?? (tried && missingName ? "Enter a name for the set." : null);

  function submit() {
    if (!parsed || !canSave) {
      setTried(true);
      (parsed === null ? daysRef : nameRef).current?.focus();
      return;
    }
    const next = { name: trimmed, days: parsed };
    onSave((current) => {
      const sets = current.reviewSets;
      const taken = clashIn(sets);
      const without = sets.filter((set) => set !== taken);
      if (editing.kind === "custom") {
        const keep = trimmed && (taken || sets.length < REVIEW_SETS_MAX);
        return {
          reviewDays: parsed,
          ...(keep ? { reviewSets: [...without, next] } : null),
        };
      }
      if (editing.kind === "new") {
        if (!taken && sets.length >= REVIEW_SETS_MAX) {
          toast.error(`Can't add ${trimmed}`, {
            description: `You have ${REVIEW_SETS_MAX} sets already.`,
          });
          return {};
        }
        return { reviewSets: [...without, next], reviewDays: parsed };
      }
      // A rename onto a name taken since the dialog opened replaces that set.
      const was = sets.find(isOriginal);
      const reviewSets = was
        ? without.map((set) => (set === was ? next : set))
        : [...without, next];
      // Editing the set in use keeps it in use.
      const inUse = same((was ?? editing.set).days, current.reviewDays);
      return { reviewSets, ...(inUse ? { reviewDays: parsed } : null) };
    });
  }

  const title =
    editing.kind === "custom"
      ? "Edit review days"
      : editing.kind === "edit"
        ? `Edit ${editing.set.name}`
        : "New review set";
  const description =
    editing.kind === "custom"
      ? "The days after you learn something that a new revision comes back."
      : "A named schedule to switch to in one tap.";

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className="flex flex-col gap-4"
    >
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-days`}>Review after these days</Label>
        <Input
          id={`${id}-days`}
          ref={daysRef}
          name="days"
          value={daysText}
          // Not "numeric": a number pad has no comma, so only one day could be typed.
          inputMode="text"
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => setDaysText(event.target.value)}
          placeholder="1, 3, 7, 21"
          aria-invalid={daysInvalid || undefined}
          aria-describedby={`${id}-days-hint`}
          className="h-11 text-base sm:h-10 sm:text-sm"
        />
        <p
          id={`${id}-days-hint`}
          role={daysInvalid ? "alert" : undefined}
          className={cn(
            "text-xs",
            daysInvalid ? "text-destructive" : "text-muted-foreground",
          )}
        >
          Whole days from 1 to 3650, separated by commas. Order doesn't matter.
        </p>
      </div>
      {parsed ? (
        <div className="flex flex-col gap-2">
          <ScheduleSteps days={parsed} />
          <p className="text-sm text-muted-foreground">{summaryOf(parsed)}.</p>
        </div>
      ) : null}
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-name`}>
          {needsName ? "Name" : "Save as a set (optional)"}
        </Label>
        <Input
          id={`${id}-name`}
          ref={nameRef}
          name="name"
          autoComplete="off"
          value={name}
          maxLength={40}
          onChange={(event) => setName(event.target.value)}
          placeholder="e.g. Finals"
          aria-invalid={nameProblem ? true : undefined}
          aria-describedby={nameProblem ? `${id}-name-error` : undefined}
          className="h-11 text-base sm:h-10 sm:text-sm"
        />
        {nameProblem ? (
          <p
            id={`${id}-name-error`}
            role="alert"
            className="text-xs text-destructive"
          >
            {nameProblem}
          </p>
        ) : clash ? (
          <p className="text-xs text-muted-foreground">
            Replaces your {clash.name} set.
          </p>
        ) : !needsName && trimmed && full ? (
          <p className="text-xs text-muted-foreground">
            You have {REVIEW_SETS_MAX} sets already, so this one won't be kept.
          </p>
        ) : null}
      </div>
      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          className="h-10 md:h-9"
          onClick={onCancel}
        >
          Cancel
        </Button>
        <Button type="submit" className="h-10 md:h-9">
          {editing.kind === "new" ? "Save and use" : "Save"}
        </Button>
      </DialogFooter>
    </form>
  );
}
