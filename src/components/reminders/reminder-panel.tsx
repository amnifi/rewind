"use client";

import { format } from "date-fns";
import {
  ArrowUpRightIcon,
  CalendarDaysIcon,
  CheckIcon,
  FileTextIcon,
  PencilIcon,
  RotateCcwIcon,
  StickyNoteIcon,
  Trash2Icon,
  TriangleAlertIcon,
} from "lucide-react";
import { useEffect, useId, useState, useTransition } from "react";
import {
  addCategory,
  editCategory,
  removeCategory,
} from "@/app/app/category-actions";
import { loadReminderSchedule } from "@/app/app/reminders/actions";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { failureText } from "@/components/app/inline-error";
import { SidePanel } from "@/components/app/side-panel";
import { updateCategories } from "@/components/categories/category-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast";
import { useDateFormat } from "@/components/use-date-format";
import { useFinePointer } from "@/hooks/use-fine-pointer";
import { useNow } from "@/hooks/use-now";
import { CATEGORY_NAME_MAX, type Category, SWATCHES } from "@/lib/category";
import { notesLinkUrl } from "@/lib/notes-link";
import type { AvatarIconName } from "@/lib/reminder-avatar";
import type { ReminderRow, SeriesScope } from "@/lib/reminders";
import { cn } from "@/lib/utils";
import { formatDue, seriesLabel } from "./parse";
import { AVATAR_ICONS, avatarLabel, ReminderAvatar } from "./reminder-avatar";
import {
  ReminderForm,
  revisionDraft,
  useDiscardGuard,
} from "./reminder-dialog";
import { useReviewSettings } from "./use-review-settings";

const SCOPE_CHOICES: { value: SeriesScope; label: string }[] = [
  { value: "this", label: "This revision" },
  { value: "following", label: "This and following revisions" },
  { value: "all", label: "The entire series" },
];

/** What the panel shows; each view of a row can lead to the others. */
export type ReminderPanelState =
  | { view: "actions" | "schedule" | "edit" | "delete"; row: ReminderRow }
  | {
      view: "new";
      categories: Category[];
      /** A revision: starts now and comes back after the review gaps. */
      revise?: boolean;
      /** From a share into the app: the title and notes to start with. */
      prefill?: { title: string; notes: string };
    }
  | { view: "category"; category?: Category };

const TITLES: Record<ReminderPanelState["view"], string> = {
  actions: "Revision",
  schedule: "Schedule",
  edit: "Edit revision",
  delete: "Delete revision",
  new: "New revision",
  category: "New category",
};

const DESCRIPTIONS: Record<ReminderPanelState["view"], string> = {
  actions: "See notes, schedule, edit, delete or complete this revision.",
  schedule: "The times of this revision.",
  edit: "Title, time, repeat, categories, notes, icon and notification.",
  delete: "Confirm deleting this revision.",
  new: "Title, time, repeat, categories, notes, icon and notification.",
  category: "Name, icon and colour of a category.",
};

/**
 * The note or doc a reminder was made from. `href` opens it in Notes, and is
 * null when `NOTES_URL` isn't set.
 */
function pageOf(row: ReminderRow, notesUrl: string | null = null) {
  if (row.note) {
    return {
      ...row.note,
      href: notesLinkUrl(notesUrl, "note", row.note.id),
      Icon: StickyNoteIcon,
    };
  }
  if (row.doc) {
    return {
      ...row.doc,
      href: notesLinkUrl(notesUrl, "doc", row.doc.id),
      Icon: FileTextIcon,
    };
  }
  return null;
}

export { pageOf as reminderPageOf };

/**
 * Everything done to a reminder away from its card: its actions, schedule,
 * editor and delete, plus New reminder and New category. A right-side panel
 * on desktop, a bottom sheet on phones.
 */
export function ReminderPanel({
  state,
  eyebrow,
  onChange,
  onComplete,
  onDelete,
  onCategoryDeleted,
  notesUrl,
}: {
  /** The Notes origin, to link a note or doc to; null when unset. */
  notesUrl: string | null;
  /** null closes it. */
  state: ReminderPanelState | null;
  eyebrow: string;
  onChange: (next: ReminderPanelState | null) => void;
  onComplete: (row: ReminderRow) => void;
  onDelete: (row: ReminderRow, scope?: SeriesScope) => void;
  onCategoryDeleted: () => void;
}) {
  const { reviewDays } = useReviewSettings();
  // Holds the last view so it stays drawn while the panel slides away.
  const [shown, setShown] = useState(state);
  if (state && state !== shown) setShown(state);
  const close = () => onChange(null);
  // An edit or new revision with typed input asks before it's dismissed.
  const guard = useDiscardGuard(close);
  return (
    <SidePanel
      open={state !== null}
      onOpenChange={(next) => {
        if (!next) guard.dismiss();
      }}
      eyebrow={eyebrow}
      title={
        shown?.view === "category" && shown.category
          ? "Edit category"
          : shown
            ? TITLES[shown.view]
            : ""
      }
      description={shown ? DESCRIPTIONS[shown.view] : ""}
      className="hue-reminders"
    >
      {shown?.view === "actions" ? (
        <ActionsView
          key={shown.row.id}
          row={shown.row}
          notesUrl={notesUrl}
          onChange={onChange}
          onComplete={onComplete}
        />
      ) : shown?.view === "schedule" ? (
        <ScheduleView
          key={shown.row.seriesId ?? shown.row.id}
          row={shown.row}
          onOpen={(row) => onChange({ view: "actions", row })}
        />
      ) : shown?.view === "edit" ? (
        <ReminderForm
          key={shown.row.id}
          variant="panel"
          draft={{
            id: shown.row.id,
            title: shown.row.title,
            notes: shown.row.notes,
            dueAt: shown.row.dueAt ? new Date(shown.row.dueAt) : null,
            remind: shown.row.remind,
            avatar: shown.row.avatar,
            avatarColor: shown.row.avatarColor,
            repeat: shown.row.repeat,
            repeatEnd: shown.row.repeatEnd,
            categories: shown.row.categories,
            scope: shown.row.seriesId ? "this" : undefined,
          }}
          dirtyRef={guard.dirty}
          onCancel={guard.dismiss}
          onDone={guard.finish}
        />
      ) : shown?.view === "new" ? (
        <ReminderForm
          key={
            shown.prefill
              ? `share:${shown.prefill.title}`
              : shown.revise
                ? "revise"
                : "new"
          }
          variant="panel"
          autoFocus
          draft={
            shown.revise
              ? revisionDraft(reviewDays, shown.categories)
              : {
                  title: shown.prefill?.title ?? "",
                  notes: shown.prefill?.notes,
                  dueAt: null,
                  remind: true,
                  categories: shown.categories,
                }
          }
          dirtyRef={guard.dirty}
          onCancel={guard.dismiss}
          onDone={guard.finish}
        />
      ) : shown?.view === "delete" ? (
        <DeleteView
          key={shown.row.id}
          row={shown.row}
          onCancel={close}
          onDelete={(scope) => {
            close();
            onDelete(shown.row, scope);
          }}
        />
      ) : shown?.view === "category" ? (
        <CategoryView
          key={shown.category?.id ?? "new"}
          category={shown.category}
          onDone={close}
          onDeleted={onCategoryDeleted}
        />
      ) : null}
      {guard.dialog}
    </SidePanel>
  );
}

function ActionsView({
  row,
  notesUrl,
  onChange,
  onComplete,
}: {
  row: ReminderRow;
  notesUrl: string | null;
  onChange: (next: ReminderPanelState | null) => void;
  onComplete: (row: ReminderRow) => void;
}) {
  const f = useDateFormat();
  const now = useNow();
  const [notes, setNotes] = useState(false);
  const page = pageOf(row, notesUrl);
  const done = row.completedAt !== null;
  const squareClass =
    "flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-xl p-1 text-[0.6875rem] font-semibold outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/40 [&_svg]:size-5";
  return (
    <div className="flex flex-col">
      <div className="flex items-start gap-3.5 pb-6">
        <ReminderAvatar
          avatar={row.avatar}
          color={row.avatarColor}
          fallback={page?.Icon}
          className="size-13 rounded-2xl bg-hue-soft text-hue [&_svg]:size-6"
        />
        <div className="min-w-0">
          <h3 className="text-lg/snug font-extrabold wrap-anywhere">
            {row.title}
          </h3>
          <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
            {[
              row.categories.map((c) => c.name).join(", ") || "Uncategorized",
              done
                ? "Completed"
                : row.dueAt && now
                  ? formatDue(new Date(row.dueAt), now, f)
                  : row.dueAt
                    ? null
                    : "No date",
              row.repeat && now ? seriesLabel(row, now, f) : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
      </div>
      <div className="mb-5 grid grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))] items-center gap-1.5 border-y py-4">
        <Button
          type="button"
          size="lg"
          aria-expanded={notes}
          onClick={() => setNotes(!notes)}
        >
          {notes ? "Hide notes" : "See notes"}
        </Button>
        <button
          type="button"
          className={squareClass}
          onClick={() => onChange({ view: "schedule", row })}
        >
          <CalendarDaysIcon aria-hidden="true" />
          Schedule
        </button>
        <button
          type="button"
          className={squareClass}
          aria-label="Edit revision"
          onClick={() => onChange({ view: "edit", row })}
        >
          <PencilIcon aria-hidden="true" />
          Edit
        </button>
        <button
          type="button"
          className={cn(squareClass, "text-destructive")}
          aria-label="Delete revision"
          onClick={() => onChange({ view: "delete", row })}
        >
          <Trash2Icon aria-hidden="true" />
          Delete
        </button>
      </div>
      {notes ? (
        <section aria-label="Notes" className="animate-fade pb-5">
          <h4 className="text-[0.625rem] font-extrabold tracking-wide text-muted-foreground uppercase">
            Notes
          </h4>
          <p className="mt-2.5 text-sm/relaxed wrap-anywhere whitespace-pre-wrap">
            {row.notes || (
              <span className="text-muted-foreground">No notes added yet.</span>
            )}
          </p>
        </section>
      ) : null}
      {page ? (
        page.href ? (
          <a
            href={page.href}
            target="_blank"
            rel="noopener noreferrer"
            className="pressable mb-5 flex min-h-11 items-center gap-2 rounded-xl border px-3 text-sm font-semibold outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/40"
          >
            <page.Icon
              aria-hidden="true"
              className="size-4 shrink-0 text-muted-foreground"
            />
            <span className="min-w-0 flex-1 truncate">
              {page.title === "untitled" ? "Untitled" : page.title}
            </span>
            <ArrowUpRightIcon aria-hidden="true" className="size-4 shrink-0" />
          </a>
        ) : (
          <div className="mb-5 flex min-h-11 items-center gap-2 rounded-xl border px-3 text-sm font-semibold">
            <page.Icon
              aria-hidden="true"
              className="size-4 shrink-0 text-muted-foreground"
            />
            <span className="min-w-0 flex-1 truncate">
              {page.title === "untitled" ? "Untitled" : page.title}
            </span>
          </div>
        )
      ) : null}
      <Button
        type="button"
        variant="outline"
        size="lg"
        onClick={() => onComplete(row)}
      >
        {done ? (
          <RotateCcwIcon data-icon="inline-start" />
        ) : (
          <CheckIcon data-icon="inline-start" />
        )}
        {done ? "Mark not done" : "Mark complete"}
      </Button>
    </div>
  );
}

type Schedule = NonNullable<Awaited<ReturnType<typeof loadReminderSchedule>>>;
type ScheduleTab = "all" | "upcoming" | "completed";

/** The real times of a reminder, from the same walk the lists use. */
function ScheduleView({
  row,
  onOpen,
}: {
  row: ReminderRow;
  onOpen: (row: ReminderRow) => void;
}) {
  const [tab, setTab] = useState<ScheduleTab>("upcoming");
  // undefined while loading, null when it failed or the reminder is gone.
  const [loaded, setLoaded] = useState<{
    key: string;
    schedule: Schedule | null;
  }>();
  const [attempt, setAttempt] = useState(0);
  const id = row.seriesId ?? row.id;
  const key = `${id}:${attempt}`;
  const schedule = loaded?.key === key ? loaded.schedule : undefined;

  useEffect(() => {
    let live = true;
    const show = (schedule: Schedule | null) => {
      if (live) setLoaded({ key, schedule });
    };
    loadReminderSchedule(id)
      .then(show)
      .catch(() => show(null));
    return () => {
      live = false;
    };
  }, [id, key]);

  const shown = schedule
    ? tab === "upcoming"
      ? schedule.upcoming
      : tab === "completed"
        ? schedule.completed
        : [...schedule.upcoming, ...schedule.completed]
    : [];

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm font-bold wrap-anywhere text-muted-foreground">
        {row.title}
      </p>
      <Tabs value={tab} onValueChange={(next) => setTab(next as ScheduleTab)}>
        <TabsList variant="line" className="grid w-full grid-cols-3">
          <TabsTrigger value="all" className="h-11">
            All
          </TabsTrigger>
          <TabsTrigger value="upcoming" className="h-11">
            Upcoming
          </TabsTrigger>
          <TabsTrigger value="completed" className="h-11">
            Completed
          </TabsTrigger>
        </TabsList>
      </Tabs>
      <div aria-live="polite" className="flex flex-col gap-3">
        {schedule === undefined ? (
          <>
            <Skeleton className="h-22 rounded-2xl" />
            <Skeleton className="h-22 rounded-2xl" />
            <Skeleton className="h-22 rounded-2xl" />
          </>
        ) : schedule === null ? (
          <div className="flex flex-col items-start gap-2 rounded-2xl border border-destructive/40 p-4">
            <p className="flex items-center gap-2 text-sm font-bold">
              <TriangleAlertIcon
                aria-hidden="true"
                className="size-4 text-destructive"
              />
              Couldn't load the schedule
            </p>
            <Button
              type="button"
              variant="outline"
              className="h-11"
              onClick={() => setAttempt(attempt + 1)}
            >
              Try again
            </Button>
          </div>
        ) : shown.length === 0 ? (
          <div className="flex flex-col items-center gap-1 rounded-2xl border border-dashed px-6 py-8 text-center">
            <CalendarDaysIcon
              aria-hidden="true"
              className="size-6 text-muted-foreground"
            />
            <p className="text-sm font-bold">
              {tab === "completed"
                ? "Nothing completed yet"
                : "No upcoming dates"}
            </p>
            <p className="text-xs text-muted-foreground">
              Revision dates appear here.
            </p>
            {tab === "all" ? null : (
              <Button
                type="button"
                variant="outline"
                className="mt-2 h-11"
                onClick={() => setTab("all")}
              >
                Show all dates
              </Button>
            )}
          </div>
        ) : (
          shown.map((occurrence) => (
            <OccurrenceRow
              key={occurrence.id}
              row={occurrence}
              onOpen={() => onOpen(occurrence)}
            />
          ))
        )}
        {schedule?.more && tab !== "completed" ? (
          <p className="text-center text-xs text-muted-foreground">
            Later dates follow the same repeat.
          </p>
        ) : null}
      </div>
    </div>
  );
}

function OccurrenceRow({
  row,
  onOpen,
}: {
  row: ReminderRow;
  onOpen: () => void;
}) {
  const f = useDateFormat();
  const now = useNow();
  const done = row.completedAt !== null;
  const due = row.dueAt ? new Date(row.dueAt) : null;
  const moved =
    row.occursAt && row.dueAt !== row.occursAt ? new Date(row.occursAt) : null;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="pressable flex min-h-20 w-full items-center gap-3.5 rounded-2xl border bg-card p-4 text-left outline-none hover:border-input focus-visible:ring-3 focus-visible:ring-ring/40"
    >
      <ReminderAvatar
        avatar={null}
        color={row.avatarColor}
        fallback={CalendarDaysIcon}
        className="size-11 rounded-2xl bg-hue-soft text-hue [&_svg]:size-5"
      />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm font-bold tabular-nums">
          {due ? format(due, f.longDay) : "No date set"}
        </span>
        <span className="text-xs text-muted-foreground tabular-nums">
          {[
            done
              ? "Completed"
              : due && now && due < now
                ? "Overdue"
                : due
                  ? format(due, f.time)
                  : "Add a date in Edit revision.",
            moved ? `Moved from ${format(moved, f.dayMonth)}` : null,
            row.title,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </span>
      {done ? (
        <CheckIcon
          aria-hidden="true"
          className="size-5 shrink-0 text-primary"
        />
      ) : null}
    </button>
  );
}

/** A one-off goes after one Delete; a series asks which of its times. */
function DeleteView({
  row,
  onCancel,
  onDelete,
}: {
  row: ReminderRow;
  onCancel: () => void;
  onDelete: (scope?: SeriesScope) => void;
}) {
  const [scope, setScope] = useState<SeriesScope>("this");
  return (
    <div className="flex flex-col gap-5">
      <span
        aria-hidden="true"
        className="grid size-14 place-items-center rounded-2xl bg-destructive/10 text-destructive [&_svg]:size-6"
      >
        <Trash2Icon />
      </span>
      <p className="text-[0.9375rem]/relaxed wrap-anywhere">
        Delete “{row.title}”? You can undo right after.
      </p>
      {row.seriesId ? (
        <RadioGroup
          value={scope}
          onValueChange={(next) => setScope(next as SeriesScope)}
          aria-label="Which revisions to delete"
          className="gap-2"
        >
          {SCOPE_CHOICES.map((choice) => (
            <Label
              key={choice.value}
              className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-3 text-sm font-semibold transition-colors hover:bg-muted/60 has-data-checked:border-primary"
            >
              <RadioGroupItem value={choice.value} />
              {choice.label}
            </Label>
          ))}
        </RadioGroup>
      ) : null}
      <div className="flex justify-end gap-2 border-t pt-5">
        <Button type="button" variant="outline" size="lg" onClick={onCancel}>
          Keep revision
        </Button>
        <Button
          type="button"
          variant="destructive"
          size="lg"
          onClick={() => onDelete(row.seriesId ? scope : undefined)}
        >
          Delete revision
        </Button>
      </div>
    </div>
  );
}

/** New category, or edit one: name, icon, colour, and delete. */
function CategoryView({
  category,
  onDone,
  onDeleted,
}: {
  category?: Category;
  onDone: () => void;
  onDeleted: () => void;
}) {
  const finePointer = useFinePointer();
  const nameId = useId();
  const hintId = useId();
  const [name, setName] = useState(category?.name ?? "");
  const [icon, setIcon] = useState(category?.icon ?? null);
  // undefined leaves a new one the next colour in the set.
  const [color, setColor] = useState(category?.color);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const colors = [
    ...SWATCHES,
    ...(color && !SWATCHES.some((s) => s.value === color)
      ? [{ value: color, label: "Current" }]
      : []),
  ];

  /** Runs a change, keeping the panel open with the reason when it fails. */
  function run(change: () => Promise<void>) {
    startTransition(async () => {
      setError(null);
      try {
        await change();
      } catch (failure) {
        setError(
          failure instanceof Error
            ? failure.message
            : "Couldn't save the category.",
        );
      }
    });
  }

  function save() {
    run(async () => {
      if (category) {
        const updated = await editCategory(category.id, { name, color, icon });
        updateCategories((current) =>
          current.map((c) => (c.id === updated.id ? updated : c)),
        );
        toast.success("Category saved");
      } else {
        const created = await addCategory(name, color, icon);
        updateCategories((current) =>
          current.some((c) => c.id === created.id)
            ? current
            : [...current, created],
        );
        toast.success(`${created.name} category created`);
      }
      onDone();
    });
  }

  async function remove() {
    if (!category) return;
    try {
      await removeCategory(category.id);
    } catch (failure) {
      return failureText("Couldn't delete the category", failure);
    }
    updateCategories((current) => current.filter((c) => c.id !== category.id));
    toast.success("Category deleted");
    onDone();
    onDeleted();
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
      className="flex flex-col gap-5"
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor={nameId}>Category name</Label>
        <Input
          id={nameId}
          name="category-name"
          autoComplete="off"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={CATEGORY_NAME_MAX}
          required
          autoFocus={!category && finePointer}
          aria-invalid={error ? true : undefined}
          aria-describedby={hintId}
          placeholder="For example, Health…"
          className="h-11 text-base sm:text-sm"
        />
        <p
          id={hintId}
          role={error ? "alert" : undefined}
          className={cn(
            "text-xs text-muted-foreground",
            error && "text-destructive",
          )}
        >
          {error ?? "Keep related revisions together in their own card."}
        </p>
      </div>
      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Icon</legend>
        <div className="grid grid-cols-6 gap-2">
          {(Object.keys(AVATAR_ICONS) as AvatarIconName[]).map((option) => {
            const Icon = AVATAR_ICONS[option];
            return (
              <button
                key={option}
                type="button"
                aria-label={avatarLabel(option)}
                aria-pressed={icon === option}
                onClick={() => setIcon(icon === option ? null : option)}
                className="flex aspect-square min-h-11 w-full items-center justify-center rounded-xl border text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 aria-pressed:border-primary aria-pressed:bg-secondary aria-pressed:text-primary"
              >
                <Icon aria-hidden="true" className="size-5" />
              </button>
            );
          })}
        </div>
      </fieldset>
      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Colour</legend>
        <div className="flex flex-wrap gap-2">
          {colors.map((swatch) => (
            <button
              key={swatch.value}
              type="button"
              aria-label={swatch.label}
              aria-pressed={color === swatch.value}
              onClick={() => setColor(swatch.value)}
              style={{ backgroundColor: swatch.value }}
              className="grid size-11 place-items-center rounded-full text-white outline-none ring-offset-2 ring-offset-background focus-visible:ring-3 focus-visible:ring-ring/40 aria-pressed:ring-2 aria-pressed:ring-primary"
            >
              {color === swatch.value ? (
                <CheckIcon aria-hidden="true" className="size-4" />
              ) : null}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="flex items-center justify-end gap-2 border-t pt-5">
        {category ? (
          <Button
            type="button"
            variant="ghost"
            size="lg"
            className="mr-auto text-destructive hover:text-destructive"
            disabled={pending}
            onClick={() => setConfirming(true)}
          >
            <Trash2Icon data-icon="inline-start" />
            Delete
          </Button>
        ) : null}
        <Button type="submit" size="lg" disabled={pending || !name.trim()}>
          {pending ? <Spinner data-icon="inline-start" /> : null}
          {category ? "Save category" : "Create category"}
        </Button>
      </div>
      {category ? (
        <ConfirmDialog
          open={confirming}
          onOpenChange={setConfirming}
          title="Delete this category?"
          description={`Revisions in “${category.name}” stay, without this category. This can't be undone.`}
          confirmLabel="Delete category"
          cancelLabel="Keep category"
          onConfirm={remove}
        />
      ) : null}
    </form>
  );
}
