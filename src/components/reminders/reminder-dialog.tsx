"use client";

import {
  BellIcon,
  CalendarPlusIcon,
  ChevronRightIcon,
  PlusIcon,
  RepeatIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import {
  createReminder,
  deleteReminder,
  restoreReminder,
  updateReminder,
} from "@/app/app/reminders/actions";
import { ChoiceSelect } from "@/components/app/choice-select";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import {
  DatePicker,
  DateTimePicker,
  TimeField,
} from "@/components/app/date-time-picker";
import { failureText, InlineError } from "@/components/app/inline-error";
import { CategoryField } from "@/components/categories/category-picker";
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
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { useDateFormat } from "@/components/use-date-format";
import { useFinePointer } from "@/hooks/use-fine-pointer";
import { useUnsavedWarning } from "@/hooks/use-unsaved-warning";
import { type Category, categoryDiff, categoryKey } from "@/lib/category";
import {
  defaultRepeatEnd,
  describeRepeat,
  parseRepeat,
  type Repeat,
  type RepeatEnd,
} from "@/lib/reminder-repeat";
import type { SeriesScope } from "@/lib/reminders";
import { cn } from "@/lib/utils";
import { offerPush } from "./ensure-push";
import { NumberInput } from "./number-input";
import {
  browserTimeZone,
  DEFAULT_HOUR,
  formatDue,
  parseReminder,
} from "./parse";
import { ReminderAvatarPicker, ReminderLookFields } from "./reminder-avatar";
import { RepeatChooser, RepeatField } from "./repeat-field";
import { useReviewSettings } from "./use-review-settings";

export type ReminderDraft = {
  /** Set to edit an existing reminder; absent creates one. */
  id?: string;
  title: string;
  notes?: string;
  dueAt: Date | null;
  remind: boolean;
  noteId?: string | null;
  noteTitle?: string | null;
  docId?: string | null;
  docTitle?: string | null;
  avatar?: string | null;
  avatarColor?: string | null;
  repeat?: Repeat | null;
  repeatEnd?: RepeatEnd | null;
  /** Its categories; a series' times share the series'. */
  categories?: Category[];
  /**
   * Set for one time of a series: which times the edit starts out for. The
   * dialog's toggle switches between this one (no repeat fields), it and
   * later ones, and the whole series (a new time moves every time by as
   * much).
   */
  scope?: SeriesScope;
};

/**
 * Asks before a form with unsaved input is dismissed (Esc, outside tap, swipe,
 * close or Cancel). The form reports into `dirty`; `dismiss` closes at once
 * when it's clean. Render `dialog` inside the surface, so the two are nested: Esc
 * and a press outside reach the question first.
 */
export function useDiscardGuard(onClose: () => void) {
  const dirty = useRef(false);
  const [asking, setAsking] = useState(false);
  function dismiss() {
    if (dirty.current) setAsking(true);
    else onClose();
  }
  /** Closes without asking: saved, deleted or discarded. */
  function finish() {
    dirty.current = false;
    setAsking(false);
    onClose();
  }
  const dialog = (
    <ConfirmDialog
      open={asking}
      onOpenChange={setAsking}
      title="Discard this revision?"
      description="What you've typed hasn't been saved."
      confirmLabel="Discard"
      cancelLabel="Keep editing"
      onConfirm={async () => {
        finish();
        return undefined;
      }}
    />
  );
  return { dirty, dismiss, finish, dialog };
}

/**
 * Title, time and alert for one reminder: editing a row on Reminders, or a new
 * one made from a line of a note or doc ("Remind me").
 */
export function ReminderDialog({
  draft,
  onOpenChange,
}: {
  /** null keeps the dialog closed. */
  draft: ReminderDraft | null;
  onOpenChange: (open: boolean) => void;
}) {
  const guard = useDiscardGuard(() => onOpenChange(false));
  return (
    <Dialog
      open={draft !== null}
      onOpenChange={(open) => {
        if (open) onOpenChange(true);
        else guard.dismiss();
      }}
    >
      {/* Capped to the window: a series with notes is taller than a laptop
      screen, so the form scrolls inside rather than off the page. */}
      <DialogContent className="hue-reminders max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain">
        {draft ? (
          // Keyed so each opening starts from its own values.
          <ReminderForm
            key={draft.id ?? "new"}
            draft={draft}
            dirtyRef={guard.dirty}
            onDone={guard.finish}
          />
        ) : null}
        {guard.dialog}
      </DialogContent>
    </Dialog>
  );
}

/** One-tap times for a reminder with no date yet. */
const QUICK_DATES: { label: string; at: () => Date }[] = [
  {
    label: "Tomorrow",
    at: () => {
      const day = new Date();
      day.setDate(day.getDate() + 1);
      day.setHours(DEFAULT_HOUR, 0, 0, 0);
      return day;
    },
  },
  {
    label: "Next week",
    at: () => {
      // The coming Monday, at the usual hour.
      const day = new Date();
      day.setDate(day.getDate() + ((8 - day.getDay()) % 7 || 7));
      day.setHours(DEFAULT_HOUR, 0, 0, 0);
      return day;
    },
  },
];

const BLANK: ReminderDraft = { title: "", dueAt: null, remind: true };

/**
 * A new revision: starts now (you've just learnt it, so the first time is
 * today) and comes back after the user's review gaps.
 */
export function revisionDraft(
  reviewDays: number[],
  categories: Category[] = [],
): ReminderDraft {
  const now = new Date();
  now.setSeconds(0, 0);
  return {
    title: "",
    dueAt: now,
    remind: true,
    repeat: { kind: "spaced", days: reviewDays },
    categories,
  };
}

/**
 * Phones: a new reminder with every field in a bottom drawer. "Save and add
 * another" saves and clears the form for the next one, leaving it open.
 */
export function NewReminderDrawer({
  open,
  onOpenChange,
  revise = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Starts it as a revision, with the user's review gaps. */
  revise?: boolean;
}) {
  // Bumped to start a fresh form after "Save and add another".
  const [round, setRound] = useState(0);
  const { reviewDays } = useReviewSettings();
  const guard = useDiscardGuard(() => onOpenChange(false));
  return (
    <Drawer
      open={open}
      onOpenChange={(next) => {
        if (next) onOpenChange(true);
        else guard.dismiss();
      }}
      showSwipeHandle
    >
      <DrawerContent className="hue-reminders rounded-t-3xl">
        {open ? (
          <ReminderForm
            key={round}
            variant="drawer"
            draft={revise ? revisionDraft(reviewDays) : BLANK}
            autoFocus={round > 0}
            dirtyRef={guard.dirty}
            onDone={guard.finish}
            onAddAnother={() => setRound((value) => value + 1)}
          />
        ) : null}
        {guard.dialog}
      </DrawerContent>
    </Drawer>
  );
}

/**
 * Title, time, repeat, categories, notes, look and notification for one
 * reminder: a dialog from a note's "Remind me", a drawer on phones, and the
 * editor view of the reminder panel (`variant="panel"`).
 */
export function ReminderForm({
  draft,
  variant = "dialog",
  autoFocus = false,
  dirtyRef,
  onCancel,
  onDone,
  onAddAnother,
}: {
  draft: ReminderDraft;
  variant?: "dialog" | "drawer" | "panel";
  autoFocus?: boolean;
  /** Told whether the form differs from its draft, for `useDiscardGuard`. */
  dirtyRef?: React.RefObject<boolean>;
  /** Cancel in the panel; goes through the discard check. Defaults to `onDone`. */
  onCancel?: () => void;
  onDone: () => void;
  /** Offers "Save and add another", which calls this instead of `onDone`. */
  onAddAnother?: () => void;
}) {
  const f = useDateFormat();
  const finePointer = useFinePointer();
  const [initial] = useState(draft);
  const [title, setTitle] = useState(draft.title);
  const [notes, setNotes] = useState(draft.notes ?? "");
  const [dueValue, setDue] = useState<Date | null>(draft.dueAt);
  const [remind, setRemind] = useState(draft.remind);
  const [repeatValue, setRepeatText] = useState(
    draft.repeat ? describeRepeat(draft.repeat) : "",
  );
  const editing = Boolean(draft.id);
  // A new one reads its time from the title, like the quick-add line:
  // "call mom monday 2am every other day". The chip's X keeps the words.
  const [keepWords, setKeepWords] = useState(false);
  // A new revision keeps its review plan; its title is just the topic.
  const revising = !editing && draft.repeat?.kind === "spaced";
  const typed =
    !editing && !keepWords && !revising && title.trim()
      ? parseReminder(title)
      : null;
  const fromTitle = typed?.dueAt ? typed : null;
  const due = fromTitle ? fromTitle.dueAt : dueValue;
  const repeatText = fromTitle
    ? fromTitle.repeat
      ? describeRepeat(fromTitle.repeat)
      : ""
    : repeatValue;
  const repeat = repeatText.trim() ? parseRepeat(repeatText) : null;
  const repeatInvalid = Boolean(due && repeatText.trim() && !repeat);
  const name = (fromTitle ? fromTitle.title : title).trim();
  // The series' end; a new repeat ends six months after its first time.
  const [endValue, setEnd] = useState<RepeatEnd | null>(
    draft.repeatEnd ?? null,
  );
  // A spaced one stops after its last review, so it has no end to set.
  const end =
    repeat && due
      ? repeat.kind === "spaced"
        ? ({ kind: "never" } as const)
        : (endValue ?? defaultRepeatEnd(due))
      : null;
  const endInvalid =
    end?.kind === "until" && due !== null && new Date(end.until) < due;
  const [scope, setScope] = useState(draft.scope);
  // One time of a series keeps the series' rule; only its own fields change.
  const onlyThis = scope === "this";
  const [look, setLook] = useState({
    avatar: draft.avatar ?? null,
    color: draft.avatarColor ?? null,
  });
  const [categories, setCategories] = useState(draft.categories ?? []);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  // What stopped a save: the field to go back to, and why.
  const [problem, setProblem] = useState<{ id: string; message: string }>();
  // The panel's Repeat settings open over the form, which keeps its values.
  const [choosingRepeat, setChoosingRepeat] = useState(false);

  const dirty =
    title !== initial.title ||
    notes !== (initial.notes ?? "") ||
    (dueValue?.getTime() ?? null) !== (initial.dueAt?.getTime() ?? null) ||
    remind !== initial.remind ||
    repeatValue !== (initial.repeat ? describeRepeat(initial.repeat) : "") ||
    JSON.stringify(endValue) !== JSON.stringify(initial.repeatEnd ?? null) ||
    look.avatar !== (initial.avatar ?? null) ||
    look.color !== (initial.avatarColor ?? null) ||
    categoryKey(categories) !== categoryKey(initial.categories ?? []);
  useUnsavedWarning(dirty);
  useEffect(() => {
    if (!dirtyRef) return;
    dirtyRef.current = dirty;
    return () => {
      dirtyRef.current = false;
    };
  }, [dirty, dirtyRef]);

  /**
   * Moves the time read from the title into the fields, so editing When or
   * Repeat by hand starts from it.
   */
  function takeFromTitle() {
    if (!fromTitle) return;
    setTitle(fromTitle.title);
    setDue(fromTitle.dueAt);
    setRepeatText(repeatText);
  }

  function changeDue(next: Date | null) {
    takeFromTitle();
    setDue(next);
  }

  function changeRepeat(next: string) {
    takeFromTitle();
    setRepeatText(next);
  }

  function save(another = false) {
    const stop = !name
      ? { id: "reminder-title", message: "Add a title first." }
      : repeatInvalid
        ? {
            id: "reminder-repeat",
            message: "That repeat can't be read. Pick one from the list.",
          }
        : endInvalid
          ? {
              id: "reminder-end",
              message: "The last day is before the first time.",
            }
          : null;
    if (stop) {
      setProblem(stop);
      setError(null);
      document.getElementById(stop.id)?.focus();
      return;
    }
    setProblem(undefined);
    const rule = due ? repeat : null;
    const dueAt = due ? due.toISOString() : null;
    setError(null);
    startTransition(async () => {
      try {
        if (draft.id) {
          await updateReminder({
            id: draft.id,
            title: name,
            notes,
            // Only a new time: for a series it moves the times it applies to.
            ...((due?.getTime() ?? null) !== (draft.dueAt?.getTime() ?? null)
              ? { dueAt }
              : {}),
            remind,
            ...(onlyThis
              ? {}
              : {
                  repeat: rule,
                  // Only a new end: "following" otherwise keeps what's left.
                  ...(end &&
                  JSON.stringify(end) !==
                    JSON.stringify(draft.repeatEnd ?? null)
                    ? { repeatEnd: end }
                    : {}),
                }),
            timeZone: browserTimeZone(),
            avatar: look.avatar,
            avatarColor: look.color,
            scope,
            // Only a change: they belong to the whole series.
            ...(categoryKey(categories) !== categoryKey(draft.categories ?? [])
              ? { categories: categoryDiff(draft.categories ?? [], categories) }
              : {}),
          });
        } else {
          await createReminder({
            title: name,
            notes,
            dueAt,
            remind,
            noteId: draft.noteId ?? null,
            noteTitle: draft.noteTitle ?? null,
            docId: draft.docId ?? null,
            docTitle: draft.docTitle ?? null,
            repeat: rule,
            repeatEnd: end,
            timeZone: browserTimeZone(),
            avatar: look.avatar,
            avatarColor: look.color,
            categoryIds: categories.map((c) => c.id),
          });
          toast.success("Revision added", {
            description: "It's on Revise.",
          });
        }
      } catch (error) {
        setError(failureText("Couldn't save the revision", error));
        document.getElementById("reminder-title")?.focus();
        return;
      }
      if (dueAt && remind) void offerPush();
      if (another && onAddAnother) onAddAnother();
      else onDone();
    });
  }

  function remove() {
    const id = draft.id;
    if (!id) return;
    setError(null);
    startTransition(async () => {
      let undo: Awaited<ReturnType<typeof deleteReminder>>;
      try {
        undo = await deleteReminder(id, scope);
      } catch (error) {
        setError(failureText("Couldn't delete the revision", error));
        return;
      }
      toast.undoable(
        scope === "all"
          ? "Series deleted"
          : scope === "following"
            ? "Revisions deleted"
            : "Revision deleted",
        { onUndo: () => void (undo && restoreReminder(undo)) },
      );
      onDone();
    });
  }

  const cannotSave = pending;
  const titleError = problem?.id === "reminder-title" ? problem.message : null;
  const titleField = (
    <div className="flex flex-col gap-2">
      <Label htmlFor="reminder-title">Title</Label>
      <div className="flex items-center gap-2">
        {variant === "panel" ? null : (
          <ReminderAvatarPicker
            avatar={look.avatar}
            color={look.color}
            onChange={(next) =>
              setLook({ avatar: next.avatar, color: next.color })
            }
          />
        )}
        <Input
          id="reminder-title"
          value={title}
          onChange={(event) => {
            setTitle(event.target.value);
            setKeepWords(false);
            setProblem(undefined);
          }}
          name="title"
          autoComplete="off"
          maxLength={500}
          autoFocus={autoFocus && finePointer}
          aria-invalid={titleError ? true : undefined}
          aria-describedby={titleError ? "reminder-title-error" : undefined}
          placeholder={
            editing
              ? undefined
              : revising
                ? "What did you learn? Like “Krebs cycle”…"
                : variant === "panel"
                  ? "What do you want to remember?"
                  : "Like “water plants every 2 days 8am”…"
          }
          className="h-10 flex-1 text-base sm:text-sm"
        />
      </div>
      <div id="reminder-title-error">
        <InlineError message={titleError} className="text-xs" />
      </div>
      {fromTitle?.dueAt ? (
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-7 min-w-0 animate-pop items-center gap-1.5 rounded-full bg-hue-soft pr-0.5 pl-2.5 text-xs font-bold text-hue">
            <BellIcon aria-hidden="true" className="size-3.5 shrink-0" />
            <span className="shrink-0 tabular-nums">
              {formatDue(fromTitle.dueAt, new Date(), f)}
            </span>
            {fromTitle.repeat ? (
              <>
                <RepeatIcon
                  aria-hidden="true"
                  className="ml-1 size-3.5 shrink-0"
                />
                <span className="truncate">
                  {describeRepeat(fromTitle.repeat)}
                </span>
              </>
            ) : null}
            <button
              type="button"
              onClick={() => setKeepWords(true)}
              aria-label="Keep the words in the title"
              className="grid size-6 place-items-center rounded-full outline-none hover:bg-background/60 focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              <XIcon className="size-3.5" />
            </button>
          </span>
          <span className="truncate text-xs text-muted-foreground">
            Saves as “{fromTitle.title}”
          </span>
        </div>
      ) : null}
    </div>
  );
  const endField = (
    <>
      {end && !onlyThis && repeat?.kind !== "spaced" ? (
        <EndField
          end={end}
          invalid={endInvalid}
          onChange={(next) => {
            takeFromTitle();
            setEnd(next);
          }}
        />
      ) : null}
    </>
  );
  const categoriesField = (
    <div className="flex flex-col gap-2">
      <Label htmlFor="reminder-categories">Categories</Label>
      <CategoryField
        id="reminder-categories"
        value={categories}
        onChange={setCategories}
      />
    </div>
  );
  const notifyField = (
    <div className="flex min-h-12 items-center justify-between gap-4 rounded-xl border px-3 py-2">
      <Label htmlFor="reminder-remind" className="flex items-center gap-2">
        <BellIcon className="size-4 text-hue" />
        {repeat ? "Notify me each time" : "Notify me at this time"}
      </Label>
      <Switch
        id="reminder-remind"
        name="remind"
        // On from the start; it alerts once a time is set.
        checked={remind}
        onCheckedChange={setRemind}
      />
    </div>
  );
  const notesField = (
    <div className="flex flex-col gap-2">
      <Label htmlFor="reminder-notes">Notes</Label>
      <Textarea
        id="reminder-notes"
        name="notes"
        autoComplete="off"
        value={notes}
        onChange={(event) => setNotes(event.target.value)}
        rows={3}
        className="text-base sm:text-sm"
      />
    </div>
  );
  const fields = (
    <>
      {titleField}
      <div className="flex flex-col gap-2">
        <Label htmlFor={due ? "reminder-due" : undefined}>When</Label>
        <div className="flex items-center gap-2">
          {due ? (
            <DateTimePicker
              id="reminder-due"
              value={due}
              onChange={changeDue}
              className="flex-1"
            />
          ) : (
            <p
              id="reminder-due"
              className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-xl border border-dashed px-3 text-sm text-muted-foreground"
            >
              <CalendarPlusIcon
                aria-hidden="true"
                className="size-4 shrink-0"
              />
              <span className="truncate">No date</span>
            </p>
          )}
          {due && onlyThis ? null : due ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Remove date"
              className="size-10 shrink-0 text-muted-foreground"
              onClick={() => changeDue(null)}
            >
              <XIcon />
            </Button>
          ) : (
            <div className="flex shrink-0 items-center gap-1.5">
              {QUICK_DATES.map((pick) => (
                <Button
                  key={pick.label}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-10 md:h-8"
                  onClick={() => changeDue(pick.at())}
                >
                  {pick.label}
                </Button>
              ))}
            </div>
          )}
        </div>
      </div>
      {due && !onlyThis ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor="reminder-repeat">Repeat</Label>
          <RepeatField
            id="reminder-repeat"
            value={repeatText}
            onChange={changeRepeat}
            start={due}
            invalid={repeatInvalid}
            describedBy="reminder-repeat-hint"
          />
          <p
            id="reminder-repeat-hint"
            role={repeatInvalid ? "alert" : undefined}
            className={cn(
              "text-xs text-muted-foreground",
              repeatInvalid && "text-destructive",
            )}
          >
            {repeat
              ? `Repeats ${describeRepeat(repeat)}. Each time is a revision of its own.`
              : repeatInvalid
                ? "Pick one from the list, use Custom, or try “every 2 weeks on Mon and Thu”."
                : "Pick one, use Custom, or type “every first Monday of the month”."}
          </p>
        </div>
      ) : null}
      {endField}
      {categoriesField}
      {notifyField}
      {editing || variant === "drawer" ? notesField : null}
    </>
  );

  if (variant === "panel" && choosingRepeat && due) {
    return (
      <RepeatChooser
        value={repeatText}
        start={due}
        onBack={() => setChoosingRepeat(false)}
        onApply={(text) => {
          changeRepeat(text);
          setChoosingRepeat(false);
        }}
      />
    );
  }

  if (variant === "panel") {
    return (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
        className="flex min-w-0 flex-col gap-5"
      >
        {scope ? (
          <div className="flex flex-col gap-2">
            <ScopeToggle value={scope} onChange={setScope} />
            <p className="text-xs text-muted-foreground">
              {scope === "all"
                ? "Saving changes every time in the series."
                : scope === "following"
                  ? "Saving changes this time and every later one."
                  : "Saving changes only this time."}
            </p>
          </div>
        ) : null}
        {titleField}
        {due ? (
          <div className="grid grid-cols-2 gap-3">
            <div className="flex min-w-0 flex-col gap-2">
              <Label htmlFor="reminder-due">Start date</Label>
              <DatePicker
                id="reminder-due"
                value={due}
                onChange={changeDue}
                className="h-11 flex-none"
              />
            </div>
            <div className="flex min-w-0 flex-col gap-2">
              <Label htmlFor="reminder-time">Time</Label>
              <TimeField
                id="reminder-time"
                value={due}
                onChange={changeDue}
                className="h-11 w-full"
              />
            </div>
            {onlyThis ? null : (
              <Button
                type="button"
                variant="ghost"
                className="col-span-2 h-11 justify-self-start text-muted-foreground"
                onClick={() => changeDue(null)}
              >
                <XIcon data-icon="inline-start" />
                Remove date
              </Button>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <p className="text-sm leading-none font-medium">Start date</p>
            <div className="flex flex-wrap gap-2">
              {QUICK_DATES.map((pick) => (
                <Button
                  key={pick.label}
                  type="button"
                  variant="outline"
                  className="h-11"
                  onClick={() => changeDue(pick.at())}
                >
                  <CalendarPlusIcon data-icon="inline-start" />
                  {pick.label}
                </Button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              Or type it in the title, like “tomorrow 5pm”.
            </p>
          </div>
        )}
        {onlyThis ? null : (
          <div className="flex flex-col gap-2">
            <Label htmlFor="reminder-repeat">Repeat</Label>
            <button
              id="reminder-repeat"
              type="button"
              disabled={!due}
              onClick={() => setChoosingRepeat(true)}
              className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-input bg-background px-3 py-2 text-left text-sm font-medium outline-none hover:border-ring/40 focus-visible:ring-3 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span className="min-w-0 truncate">
                {!due
                  ? "Set a date to repeat"
                  : repeat
                    ? describeRepeat(repeat).replace(/^./, (c) =>
                        c.toUpperCase(),
                      )
                    : "Does not repeat"}
              </span>
              <ChevronRightIcon
                aria-hidden="true"
                className="size-4 shrink-0 text-muted-foreground"
              />
            </button>
          </div>
        )}
        {endField}
        {categoriesField}
        {notesField}
        <fieldset className="flex min-w-0 flex-col gap-4">
          <legend className="sr-only">Icon and colour</legend>
          <ReminderLookFields
            roomy
            avatar={look.avatar}
            color={look.color}
            onChange={setLook}
          />
        </fieldset>
        {notifyField}
        <InlineError message={error} />
        <footer className="flex justify-end gap-2 border-t pt-5">
          {draft.id ? null : onAddAnother ? (
            <Button
              type="button"
              variant="ghost"
              size="lg"
              className="mr-auto"
              disabled={cannotSave}
              onClick={() => save(true)}
            >
              Add another
            </Button>
          ) : null}
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={pending}
            onClick={onCancel ?? onDone}
          >
            Cancel
          </Button>
          <Button type="submit" size="lg" disabled={cannotSave}>
            {pending ? <Spinner data-icon="inline-start" /> : null}
            Save revision
          </Button>
        </footer>
      </form>
    );
  }

  if (variant === "drawer") {
    return (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
        className="flex min-h-0 flex-1 flex-col"
      >
        <DrawerHeader className="text-left">
          <DrawerTitle className="flex items-center gap-2.5 text-lg font-extrabold">
            <DialogIcon />
            New revision
          </DrawerTitle>
          <DrawerDescription className="sr-only">
            Title, time, repeat, notification and notes.
          </DrawerDescription>
        </DrawerHeader>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain p-4">
          {fields}
          <InlineError message={error} />
        </div>
        <DrawerFooter className="grid grid-cols-2 border-t pt-4 pb-[max(--spacing(4),env(safe-area-inset-bottom))]">
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={cannotSave}
            onClick={() => save(true)}
          >
            <PlusIcon data-icon="inline-start" />
            Save and add another
          </Button>
          <Button type="submit" size="lg" disabled={cannotSave}>
            {pending ? <Spinner data-icon="inline-start" /> : null}
            Save
          </Button>
        </DrawerFooter>
      </form>
    );
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
      className="flex min-w-0 flex-col gap-4"
    >
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2.5 text-lg font-extrabold">
          <DialogIcon />
          {editing ? "Edit revision" : "New revision"}
        </DialogTitle>
        {scope ? (
          <DialogDescription>
            {scope === "all"
              ? "Saving changes every time in the series."
              : scope === "following"
                ? "Saving changes this time and every later one."
                : "Saving changes only this time."}
          </DialogDescription>
        ) : null}
      </DialogHeader>
      {scope ? <ScopeToggle value={scope} onChange={setScope} /> : null}
      {fields}
      <InlineError message={error} />
      <DialogFooter className="gap-2 sm:justify-between">
        {editing ? (
          <Button
            type="button"
            variant="ghost"
            className="h-10 text-destructive hover:text-destructive md:h-9"
            disabled={pending}
            onClick={() => remove()}
          >
            <Trash2Icon data-icon="inline-start" />
            {scope === "all"
              ? "Delete series"
              : scope === "following"
                ? "Delete these"
                : "Delete"}
          </Button>
        ) : (
          <span />
        )}
        <Button type="submit" className="h-10 md:h-9" disabled={cannotSave}>
          {pending ? <Spinner data-icon="inline-start" /> : null}
          {editing ? "Save" : "Add revision"}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** The section's duotone bell beside the dialog and drawer titles. */
function DialogIcon() {
  return (
    <span
      aria-hidden="true"
      className="grid size-9 shrink-0 -rotate-3 place-items-center rounded-xl bg-hue-soft text-hue ring-1 ring-hue ring-inset [&_svg]:size-4.5 [&_svg]:fill-hue-soft"
    >
      <BellIcon />
    </span>
  );
}

/** Ends: never, on a day, or after a number of times, like Outlook. */
function EndField({
  end,
  invalid,
  onChange,
}: {
  end: RepeatEnd;
  invalid: boolean;
  onChange: (end: RepeatEnd) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor="reminder-end">Ends</Label>
      <div className="flex items-center gap-2">
        <ChoiceSelect
          id="reminder-end"
          value={end.kind}
          onChange={(kind) => {
            if (kind === "never") onChange({ kind: "never" });
            else if (kind === "count") onChange({ kind: "count", count: 10 });
            else onChange(defaultRepeatEnd(new Date()));
          }}
          options={[
            { value: "until", label: "On" },
            { value: "count", label: "After" },
            { value: "never", label: "Never" },
          ]}
          className="w-28 shrink-0"
        />
        {end.kind === "until" ? (
          <DatePicker
            aria-label="Last day"
            value={new Date(end.until)}
            aria-invalid={invalid || undefined}
            aria-describedby={invalid ? "reminder-end-error" : undefined}
            onChange={(day) => {
              // The end of that day, on this device's clock.
              const until = new Date(day);
              until.setHours(23, 59, 59, 999);
              onChange({ kind: "until", until: until.toISOString() });
            }}
          />
        ) : end.kind === "count" ? (
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <NumberInput
              name="count"
              autoComplete="off"
              aria-label="Number of times"
              min={1}
              max={999}
              value={end.count}
              onValueChange={(count) => onChange({ kind: "count", count })}
              className="h-10 w-24 text-base tabular-nums sm:text-sm"
            />
            <span className="text-sm text-muted-foreground">times</span>
          </div>
        ) : null}
      </div>
      <div id="reminder-end-error">
        <InlineError
          message={invalid ? "The last day is before the first time." : null}
          className="text-xs"
        />
      </div>
    </div>
  );
}

const SCOPES: { value: SeriesScope; label: string; short: string }[] = [
  { value: "this", label: "This revision", short: "This" },
  { value: "following", label: "This and following", short: "Following" },
  { value: "all", label: "Entire series", short: "Series" },
];

/** Which times of the series Save and Delete act on, like Outlook's. */
function ScopeToggle({
  value,
  onChange,
}: {
  value: SeriesScope;
  onChange: (scope: SeriesScope) => void;
}) {
  return (
    <fieldset className="grid grid-cols-3 gap-1 rounded-full bg-muted p-1">
      <legend className="sr-only">Apply to</legend>
      {SCOPES.map((scope) => (
        <button
          key={scope.value}
          type="button"
          aria-pressed={value === scope.value}
          onClick={() => onChange(scope.value)}
          className="h-9 min-w-0 truncate rounded-full px-2 text-sm font-semibold text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-xs aria-pressed:ring-1 aria-pressed:ring-border md:h-8"
        >
          <span className="sm:hidden">{scope.short}</span>
          <span className="max-sm:hidden">{scope.label}</span>
        </button>
      ))}
    </fieldset>
  );
}
