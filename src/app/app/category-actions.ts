"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import {
  type Category,
  changeItemCategories,
  createCategory,
  deleteCategory,
  listCategories,
  updateCategory,
} from "@/lib/categories";
import {
  CATEGORY_NAME_MAX,
  isCategoryColor,
  isCategoryIcon,
} from "@/lib/category";
import { getCurrentUser } from "@/lib/session";

const idSchema = z.string().min(1).max(100);
const kindSchema = z.enum(["reminder"]);
const nameSchema = z.string().max(CATEGORY_NAME_MAX * 2);
const colorSchema = z
  .string()
  .refine(isCategoryColor, "Not a #rrggbb colour")
  .nullable();

const iconSchema = z
  .string()
  .refine(isCategoryIcon, "Not a category icon")
  .nullable();

/** The caller's categories, for the picker. */
export async function listMyCategories(): Promise<Category[]> {
  const user = await getCurrentUser();
  const rows = await listCategories(user.id);
  return rows.map(({ id, name, color, icon }) => ({ id, name, color, icon }));
}

/** Adds a category (or finds the one with that name). Throws on bad input. */
export async function addCategory(
  name: string,
  color?: string | null,
  icon?: string | null,
) {
  const user = await getCurrentUser();
  const created = await createCategory(user.id, {
    name: nameSchema.parse(name),
    color: color === undefined ? undefined : colorSchema.parse(color),
    icon: icon === undefined ? undefined : iconSchema.parse(icon),
  });
  if ("error" in created) throw new Error(created.error);
  refresh();
  return created;
}

export async function editCategory(
  id: string,
  input: { name?: string; color?: string | null; icon?: string | null },
) {
  const user = await getCurrentUser();
  const updated = await updateCategory(user.id, idSchema.parse(id), {
    name: input.name === undefined ? undefined : nameSchema.parse(input.name),
    color:
      input.color === undefined ? undefined : colorSchema.parse(input.color),
    icon: input.icon === undefined ? undefined : iconSchema.parse(input.icon),
  });
  if ("error" in updated) throw new Error(updated.error);
  refresh();
  return updated;
}

/** Deletes a category; items in it stay, without it. */
export async function removeCategory(id: string) {
  const user = await getCurrentUser();
  const removed = await deleteCategory(user.id, idSchema.parse(id));
  refresh();
  return removed !== null;
}

const changeSchema = z.object({
  add: z.array(idSchema).max(50).default([]),
  remove: z.array(idSchema).max(50).default([]),
});

/**
 * Adds and removes categories on an item, leaving any others. Returns the
 * ones it ends up in, or null without access.
 */
export async function changeCategoriesOf(
  kind: "reminder",
  itemId: string,
  change: z.input<typeof changeSchema>,
) {
  const user = await getCurrentUser();
  const result = await changeItemCategories(
    user.id,
    kindSchema.parse(kind),
    idSchema.parse(itemId),
    changeSchema.parse(change),
  );
  refresh();
  return result?.categories ?? null;
}
