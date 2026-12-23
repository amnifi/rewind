"use client";

import {
  ArrowLeftIcon,
  CheckIcon,
  PencilIcon,
  PlusIcon,
  TagIcon,
  Trash2Icon,
} from "lucide-react";
import { useId, useMemo, useState, useTransition } from "react";
import {
  addCategory,
  changeCategoriesOf,
  editCategory,
  removeCategory,
} from "@/app/app/category-actions";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { failureText, InlineError } from "@/components/app/inline-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { toast } from "@/components/ui/toast";
import { useFinePointer } from "@/hooks/use-fine-pointer";
import {
  CATEGORY_NAME_MAX,
  type Category,
  type CategoryKind,
  categoryDiff,
  categoryKey,
  SWATCHES,
} from "@/lib/category";
import { cn } from "@/lib/utils";
import {
  updateCategories,
  useAllCategories,
  useResolvedCategories,
} from "./category-store";

/** A category's colour dot; neutral when it has none. */
export function CategoryDot({
  color,
  className,
}: {
  color: string | null;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "size-2 shrink-0 rounded-full",
        !color && "bg-muted-foreground/50",
        className,
      )}
      style={color ? { backgroundColor: color } : undefined}
    />
  );
}

/** Categories as small pills, in the user's order. */
export function CategoryChips({
  categories,
  size = "default",
  className,
}: {
  categories: Category[];
  /** `sm` for list rows. */
  size?: "sm" | "default";
  className?: string;
}) {
  const shown = useResolvedCategories(categories);
  if (!shown.length) return null;
  return (
    // Spans, so the chips can sit inside a button or link.
    <span className={cn("flex min-w-0 flex-wrap gap-1", className)}>
      {shown.map((c) => (
        <span
          key={c.id}
          className={cn(
            "inline-flex min-w-0 items-center gap-1.5 rounded-full border bg-background font-semibold text-foreground",
            size === "sm" ? "h-5 px-1.5 text-[11px]" : "h-6 px-2 text-xs",
          )}
        >
          <CategoryDot color={c.color} />
          <span className="truncate">{c.name}</span>
        </span>
      ))}
    </span>
  );
}

/**
 * Pick any number of categories, and add, rename, recolour or delete them in
 * place: type to filter, Enter picks the match or makes a new one. Edits to
 * categories save at once; the picked set goes to `onChange`.
 */
export function CategoryPicker({
  value,
  onChange,
  trigger,
  align = "start",
  error: changeError,
  onOpenChange,
}: {
  value: Category[];
  onChange: (next: Category[]) => void;
  /** Why the last pick wasn't saved. */
  error?: string | null;
  /** The button that opens it, as a `render` element. */
  trigger: React.ReactElement;
  align?: "start" | "center" | "end";
  /** Told when the picker opens or closes. */
  onOpenChange?: (open: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);

  return (
    <>
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          onOpenChange?.(next);
          if (!next) setEditing(null);
        }}
      >
        <PopoverTrigger render={trigger} />
        <PopoverContent
          align={align}
          className="w-72 gap-0 overflow-hidden rounded-2xl p-0"
        >
          {open ? (
            <PickerBody
              value={value}
              onChange={onChange}
              changeError={changeError}
              editing={editing}
              onEdit={setEditing}
              onDelete={(category) => {
                // The picker makes way for the question and comes back after.
                setOpen(false);
                onOpenChange?.(false);
                setDeleting(category);
              }}
            />
          ) : null}
        </PopoverContent>
      </Popover>
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(next) => {
          if (next) return;
          setDeleting(null);
          setOpen(true);
          onOpenChange?.(true);
        }}
        title="Delete this category?"
        description={`Items in “${deleting?.name ?? ""}” stay; they just leave the category. This can't be undone.`}
        confirmLabel="Delete for good"
        onConfirm={async () => {
          if (!deleting) return;
          const { id, name } = deleting;
          try {
            await removeCategory(id);
          } catch (error) {
            return failureText("Couldn't delete the category", error);
          }
          updateCategories((current) => current.filter((c) => c.id !== id));
          toast.success(`Deleted “${name}”`);
          if (value.some((c) => c.id === id)) {
            onChange(value.filter((c) => c.id !== id));
          }
          setEditing(null);
        }}
      />
    </>
  );
}

function PickerBody({
  value,
  onChange,
  changeError,
  editing,
  onEdit,
  onDelete,
}: {
  value: Category[];
  onChange: (next: Category[]) => void;
  changeError?: string | null;
  /** The category open for editing, instead of the list. */
  editing: Category | null;
  onEdit: (category: Category | null) => void;
  onDelete: (category: Category) => void;
}) {
  const all = useAllCategories(true);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const listId = useId();
  const finePointer = useFinePointer();
  const picked = new Set(value.map((c) => c.id));

  const q = query.trim().toLowerCase();
  const shown = useMemo(
    () => (all ?? []).filter((c) => !q || c.name.toLowerCase().includes(q)),
    [all, q],
  );
  const exact = (all ?? []).find((c) => c.name.toLowerCase() === q);

  function inOrder(ids: Set<string>) {
    const order = all ?? value;
    return order.filter((c) => ids.has(c.id));
  }

  function toggle(c: Category) {
    const next = new Set(picked);
    if (next.has(c.id)) next.delete(c.id);
    else next.add(c.id);
    onChange(inOrder(next));
  }

  function create() {
    const name = query.trim();
    if (!name) return;
    setError(null);
    startTransition(async () => {
      try {
        const created = await addCategory(name);
        updateCategories((current) =>
          current.some((c) => c.id === created.id)
            ? current
            : [...current, created],
        );
        if (!picked.has(created.id)) onChange([...value, created]);
        setQuery("");
      } catch (error) {
        setError(failureText("Couldn't add the category", error));
      }
    });
  }

  if (editing) {
    return (
      <EditCategory
        category={editing}
        onDone={() => onEdit(null)}
        onDelete={() => onDelete(editing)}
      />
    );
  }

  return (
    <div className="flex flex-col">
      <div className="border-b p-2">
        <Input
          autoFocus={finePointer}
          name="category"
          autoComplete="off"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          maxLength={CATEGORY_NAME_MAX}
          placeholder="Find or add a category…"
          aria-label="Find or add a category"
          aria-controls={listId}
          className="h-10 rounded-full text-base sm:text-sm md:h-9"
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
            e.preventDefault();
            if (exact) toggle(exact);
            else if (q) create();
          }}
        />
        <InlineError
          message={error ?? changeError}
          className="px-2 pt-2 text-xs"
        />
      </div>
      <ul
        id={listId}
        aria-label="Categories"
        className="flex max-h-72 flex-col overflow-y-auto overscroll-contain p-1"
      >
        {all === null ? (
          <li className="px-2 py-3 text-sm text-muted-foreground">Loading…</li>
        ) : null}
        {all !== null && !all.length && !q ? (
          <li className="px-2 py-3 text-sm text-muted-foreground">
            No categories yet. Type a name to add one.
          </li>
        ) : null}
        {shown.map((c) => (
          <li key={c.id} className="group/cat flex items-center gap-1">
            <button
              type="button"
              aria-pressed={picked.has(c.id)}
              onClick={() => toggle(c)}
              className="flex h-10 min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2 text-left text-sm font-medium outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/40 aria-pressed:font-semibold md:h-9"
            >
              <span
                className={cn(
                  "flex size-4 shrink-0 items-center justify-center rounded-[5px] border-[1.5px] border-input transition-colors",
                  picked.has(c.id) &&
                    "border-primary bg-primary text-primary-foreground",
                )}
              >
                {picked.has(c.id) ? <CheckIcon className="size-3" /> : null}
              </span>
              <CategoryDot color={c.color} />
              <span className="truncate">{c.name}</span>
            </button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Edit ${c.name}`}
              className="size-10 shrink-0 text-muted-foreground/70 hover:text-foreground md:size-8"
              onClick={() => onEdit(c)}
            >
              <PencilIcon />
            </Button>
          </li>
        ))}
        {q && !exact ? (
          <li>
            <button
              type="button"
              disabled={pending}
              onClick={create}
              className="flex h-10 w-full min-w-0 items-center gap-2.5 rounded-lg px-2 text-left text-sm font-semibold text-primary outline-none hover:bg-primary/10 focus-visible:ring-3 focus-visible:ring-ring/40 disabled:opacity-60 md:h-9"
            >
              <PlusIcon className="size-4 shrink-0" />
              <span className="truncate">
                Add “{query.trim().slice(0, CATEGORY_NAME_MAX)}”
              </span>
            </button>
          </li>
        ) : null}
      </ul>
    </div>
  );
}

function EditCategory({
  category,
  onDone,
  onDelete,
}: {
  category: Category;
  onDone: () => void;
  onDelete: () => void;
}) {
  const [name, setName] = useState(category.name);
  const [color, setColor] = useState(category.color);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const nameId = useId();
  const errorId = useId();
  const finePointer = useFinePointer();

  function save() {
    const trimmed = name.trim();
    if (!trimmed) return;
    if (trimmed === category.name && color === category.color) {
      onDone();
      return;
    }
    setError(null);
    startTransition(async () => {
      try {
        const updated = await editCategory(category.id, {
          name: trimmed,
          color,
        });
        updateCategories((current) =>
          current.map((c) => (c.id === updated.id ? updated : c)),
        );
        onDone();
      } catch (error) {
        setError(failureText("Couldn't save the category", error));
        document.getElementById(nameId)?.focus();
      }
    });
  }

  return (
    <form
      className="flex flex-col gap-3 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <div className="flex items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Back"
          className="size-10 text-muted-foreground md:size-8"
          onClick={onDone}
        >
          <ArrowLeftIcon />
        </Button>
        <h3 className="text-sm font-bold">Edit category</h3>
      </div>
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor={nameId}
          className="text-xs font-semibold text-muted-foreground"
        >
          Name
        </label>
        <Input
          id={nameId}
          name="category-name"
          autoComplete="off"
          autoFocus={finePointer}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          value={name}
          maxLength={CATEGORY_NAME_MAX}
          onChange={(e) => setName(e.target.value)}
          className="h-10 text-base sm:text-sm md:h-9"
        />
      </div>
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-xs font-semibold text-muted-foreground">
          Colour
        </legend>
        <div className="flex flex-wrap gap-1">
          <button
            type="button"
            aria-label="No colour"
            aria-pressed={color === null}
            onClick={() => setColor(null)}
            className="flex size-10 items-center justify-center rounded-full outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/40 aria-pressed:ring-2 aria-pressed:ring-ring md:size-7"
          >
            <CategoryDot color={null} className="size-4" />
          </button>
          {SWATCHES.map((swatch) => (
            <button
              key={swatch.value}
              type="button"
              aria-label={swatch.label}
              aria-pressed={color === swatch.value}
              onClick={() => setColor(swatch.value)}
              className="flex size-10 items-center justify-center rounded-full outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/40 aria-pressed:ring-2 aria-pressed:ring-ring md:size-7"
            >
              <CategoryDot color={swatch.value} className="size-4" />
            </button>
          ))}
        </div>
      </fieldset>
      <div className="flex items-center gap-2 pt-1">
        <Button
          type="button"
          variant="ghost"
          className="h-10 text-destructive hover:text-destructive md:h-8"
          disabled={pending}
          onClick={onDelete}
        >
          <Trash2Icon data-icon="inline-start" />
          Delete
        </Button>
        <Button
          type="submit"
          className="ml-auto h-10 md:h-8"
          disabled={pending || !name.trim()}
        >
          Save
        </Button>
      </div>
      <div id={errorId}>
        <InlineError message={error} className="text-xs" />
      </div>
    </form>
  );
}

/**
 * An open note's, doc's or reminder's categories with the picker: each pick
 * saves right away.
 */
export function ItemCategories({
  kind,
  itemId,
  initial,
  className,
}: {
  kind: CategoryKind;
  itemId: string;
  initial: Category[];
  className?: string;
}) {
  const [value, setValue] = useState(initial);
  // The page refreshed with new ones (the assistant changed them): take them.
  const [seen, setSeen] = useState(() => categoryKey(initial));
  if (categoryKey(initial) !== seen) {
    setSeen(categoryKey(initial));
    setValue(initial);
  }
  const shown = useResolvedCategories(value);
  const [error, setError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [, startTransition] = useTransition();

  function change(next: Category[]) {
    const before = value;
    setValue(next);
    setError(null);
    startTransition(async () => {
      try {
        const saved = await changeCategoriesOf(
          kind,
          itemId,
          categoryDiff(before, next),
        );
        if (saved === null) throw new Error("You can't change this one.");
        setValue(saved);
      } catch (error) {
        setValue(before);
        setError(failureText("Couldn't change categories", error));
      }
    });
  }

  return (
    <>
      <CategoryPicker
        value={shown}
        onChange={change}
        error={error}
        onOpenChange={setPickerOpen}
        trigger={
          <button
            type="button"
            aria-label={
              shown.length
                ? `Categories: ${shown.map((c) => c.name).join(", ")}. Change`
                : "Add a category"
            }
            className={cn(
              "flex min-h-10 max-w-full min-w-0 items-center gap-1.5 rounded-full px-2 text-xs font-semibold text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 data-popup-open:bg-muted md:min-h-7",
              className,
            )}
          >
            <TagIcon aria-hidden="true" className="size-3.5 shrink-0" />
            {shown.length ? (
              <CategoryChips categories={shown} className="py-1" />
            ) : (
              <span>Add category</span>
            )}
          </button>
        }
      />
      {/* The picker shows it while open; a save that fails after it closed
      still has to be seen. */}
      {pickerOpen ? null : <InlineError message={error} className="text-xs" />}
    </>
  );
}

/**
 * The picker over a form's own state, for something not saved yet (a new
 * reminder) or saved with the rest of the form.
 */
export function CategoryField({
  id,
  value,
  onChange,
}: {
  id?: string;
  value: Category[];
  onChange: (next: Category[]) => void;
}) {
  const shown = useResolvedCategories(value);
  return (
    <CategoryPicker
      value={shown}
      onChange={onChange}
      trigger={
        <button
          id={id}
          type="button"
          className="flex min-h-10 w-full min-w-0 items-center gap-2 rounded-xl border border-input bg-background px-3 py-1.5 text-left text-sm outline-none hover:border-ring/40 focus-visible:ring-3 focus-visible:ring-ring/40 data-popup-open:border-ring/50"
        >
          <TagIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground"
          />
          {shown.length ? (
            <CategoryChips categories={shown} />
          ) : (
            <span className="text-muted-foreground">No category</span>
          )}
        </button>
      }
    />
  );
}
