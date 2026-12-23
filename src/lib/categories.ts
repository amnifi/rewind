import { and, asc, count, eq, inArray, isNull, max, sql } from "drizzle-orm";
import { db } from "@/db";
import { category, itemCategory, reminder } from "@/db/schema";
import {
  CATEGORIES_MAX,
  CATEGORY_NAME_MAX,
  type Category,
  type CategoryKind,
  isCategoryColor,
  isCategoryIcon,
  nextSwatch,
} from "@/lib/category";

export type { Category, CategoryKind };

const columns = {
  id: category.id,
  name: category.name,
  color: category.color,
  icon: category.icon,
};

const itemColumn = { reminder: itemCategory.reminderId } as const;

/** A reminder row key (`<id>@<time>`) names its series; categories sit there. */
function itemKey(kind: CategoryKind, itemId: string) {
  return kind === "reminder" ? itemId.split("@")[0] : itemId;
}

function cleanName(name: string) {
  return name.replace(/\s+/g, " ").trim().slice(0, CATEGORY_NAME_MAX);
}

/**
 * The user's categories in their order, each with how many items it holds
 * and how many of those are reminders.
 */
export async function listCategories(userId: string) {
  return db
    .select({
      ...columns,
      count: count(itemCategory.id),
      reminders: count(itemCategory.reminderId),
    })
    .from(category)
    .leftJoin(itemCategory, eq(itemCategory.categoryId, category.id))
    .where(eq(category.userId, userId))
    .groupBy(category.id)
    .orderBy(asc(category.position), asc(category.createdAt));
}

async function byName(userId: string, name: string) {
  const [row] = await db
    .select(columns)
    .from(category)
    .where(
      and(
        eq(category.userId, userId),
        sql`lower(${category.name}) = lower(${name})`,
      ),
    )
    .limit(1);
  return row ?? null;
}

/**
 * Adds a category; one with the same name (any case) is returned as is.
 * Without a colour it takes the next swatch.
 */
export async function createCategory(
  userId: string,
  input: { name: string; color?: string | null; icon?: string | null },
): Promise<Category | { error: string }> {
  const name = cleanName(input.name);
  if (!name) return { error: "A category needs a name." };
  if (input.color && !isCategoryColor(input.color)) {
    return { error: "Colour must be #rrggbb." };
  }
  if (input.icon && !isCategoryIcon(input.icon)) {
    return { error: "That isn't one of the category icons." };
  }
  const existing = await byName(userId, name);
  if (existing) return existing;
  const [stats] = await db
    .select({ total: count(), last: max(category.position) })
    .from(category)
    .where(eq(category.userId, userId));
  if ((stats?.total ?? 0) >= CATEGORIES_MAX) {
    return { error: `You can keep up to ${CATEGORIES_MAX} categories.` };
  }
  const [created] = await db
    .insert(category)
    .values({
      userId,
      name,
      color:
        input.color === undefined ? nextSwatch(stats?.total ?? 0) : input.color,
      icon: input.icon ?? null,
      position: (stats?.last ?? -1) + 1,
    })
    .onConflictDoNothing()
    .returning(columns);
  // Lost a race with the same name.
  return created ?? (await byName(userId, name)) ?? { error: "Try again." };
}

/** Renames, recolours or changes the icon of one of the user's categories. */
export async function updateCategory(
  userId: string,
  id: string,
  input: { name?: string; color?: string | null; icon?: string | null },
): Promise<Category | { error: string }> {
  const name = input.name === undefined ? undefined : cleanName(input.name);
  if (name === "") return { error: "A category needs a name." };
  if (input.color && !isCategoryColor(input.color)) {
    return { error: "Colour must be #rrggbb." };
  }
  if (input.icon && !isCategoryIcon(input.icon)) {
    return { error: "That isn't one of the category icons." };
  }
  if (name) {
    const clash = await byName(userId, name);
    if (clash && clash.id !== id) {
      return { error: `There is already a category called “${clash.name}”.` };
    }
  }
  const [updated] = await db
    .update(category)
    .set({
      ...(name ? { name } : {}),
      ...(input.color !== undefined ? { color: input.color } : {}),
      ...(input.icon !== undefined ? { icon: input.icon } : {}),
    })
    .where(and(eq(category.id, id), eq(category.userId, userId)))
    .returning(columns);
  return updated ?? { error: "No such category." };
}

/** Deletes a category; its items just lose it. Returns it, or null. */
export async function deleteCategory(userId: string, id: string) {
  const [removed] = await db
    .delete(category)
    .where(and(eq(category.id, id), eq(category.userId, userId)))
    .returning(columns);
  return removed ?? null;
}

/**
 * Ids for these names, making the ones that don't exist yet. Names that
 * can't be made (blank, over the limit) come back in `failed`.
 */
export async function categoryIdsFor(userId: string, names: string[]) {
  const ids: string[] = [];
  const failed: { name: string; error: string }[] = [];
  for (const name of names) {
    const result = await createCategory(userId, { name });
    if ("error" in result) failed.push({ name, error: result.error });
    else ids.push(result.id);
  }
  return { ids, failed };
}

/** The item's title when the user may categorise it: their own live reminder. */
export async function categorisable(
  userId: string,
  kind: CategoryKind,
  itemId: string,
) {
  const id = itemKey(kind, itemId);
  const [row] = await db
    .select({ id: reminder.id, title: reminder.title })
    .from(reminder)
    .where(
      and(
        eq(reminder.id, id),
        eq(reminder.userId, userId),
        isNull(reminder.deletedAt),
      ),
    )
    .limit(1);
  return row ?? null;
}

/** Keeps only ids of the user's own categories. */
async function ownIds(userId: string, ids: string[]) {
  if (!ids.length) return [];
  const rows = await db
    .select({ id: category.id })
    .from(category)
    .where(and(eq(category.userId, userId), inArray(category.id, ids)));
  return rows.map((row) => row.id);
}

/**
 * Adds and removes categories on one item. Returns the item with the
 * categories it ends up in, or null when the user can't categorise it.
 */
export async function changeItemCategories(
  userId: string,
  kind: CategoryKind,
  itemId: string,
  change: { add?: string[]; remove?: string[] },
) {
  const item = await categorisable(userId, kind, itemId);
  if (!item) return null;
  const column = itemColumn[kind];
  const mine = and(eq(itemCategory.userId, userId), eq(column, item.id));
  const remove = change.remove ?? [];
  if (remove.length) {
    await db
      .delete(itemCategory)
      .where(and(mine, inArray(itemCategory.categoryId, remove)));
  }
  const add = await ownIds(userId, change.add ?? []);
  if (add.length) {
    await db
      .insert(itemCategory)
      .values(
        add.map((categoryId) => ({
          userId,
          categoryId,
          reminderId: item.id,
        })),
      )
      .onConflictDoNothing();
  }
  const categories =
    (await categoriesOf(userId, kind, [item.id])).get(item.id) ?? [];
  return { ...item, categories };
}

/** Each item's categories, in the user's order; items with none are left out. */
export async function categoriesOf(
  userId: string,
  kind: CategoryKind,
  itemIds: string[],
) {
  const out = new Map<string, Category[]>();
  const ids = [...new Set(itemIds.map((id) => itemKey(kind, id)))];
  if (!ids.length) return out;
  const column = itemColumn[kind];
  const rows = await db
    .select({ itemId: column, ...columns })
    .from(itemCategory)
    .innerJoin(category, eq(category.id, itemCategory.categoryId))
    .where(and(eq(itemCategory.userId, userId), inArray(column, ids)))
    .orderBy(asc(category.position), asc(category.createdAt));
  for (const { itemId, ...row } of rows) {
    if (!itemId) continue;
    out.set(itemId, [...(out.get(itemId) ?? []), row]);
  }
  return out;
}

/** The categories of a reminder row key, through its series. */
export function reminderSeriesId(ref: string) {
  return itemKey("reminder", ref);
}

/** Copies one reminder's categories to another, for a series split in two. */
export async function copyReminderCategories(
  userId: string,
  fromId: string,
  toId: string,
) {
  const rows = await db
    .select({ categoryId: itemCategory.categoryId })
    .from(itemCategory)
    .where(
      and(eq(itemCategory.userId, userId), eq(itemCategory.reminderId, fromId)),
    );
  if (!rows.length) return;
  await db
    .insert(itemCategory)
    .values(
      rows.map(({ categoryId }) => ({ userId, categoryId, reminderId: toId })),
    )
    .onConflictDoNothing();
}

/** The live reminders in one category. */
export async function listCategoryItems(userId: string, categoryId: string) {
  const [found] = await db
    .select(columns)
    .from(category)
    .where(and(eq(category.id, categoryId), eq(category.userId, userId)))
    .limit(1);
  if (!found) return null;
  const rows = await db
    .select({ reminderId: itemCategory.reminderId })
    .from(itemCategory)
    .where(
      and(
        eq(itemCategory.userId, userId),
        eq(itemCategory.categoryId, categoryId),
      ),
    );
  const items: { kind: CategoryKind; id: string; title: string }[] = [];
  for (const row of rows) {
    if (!row.reminderId) continue;
    const item = await categorisable(userId, "reminder", row.reminderId);
    if (item) items.push({ kind: "reminder", ...item });
  }
  return { category: found, items };
}
