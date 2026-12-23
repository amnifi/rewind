import { tool } from "ai";
import { z } from "zod";
import { BATCH_MAX, batchIds, eachItem } from "@/lib/assistant-batch";
import {
  categoriesOf,
  categoryIdsFor,
  changeItemCategories,
  createCategory,
  deleteCategory,
  listCategories,
  listCategoryItems,
  updateCategory,
} from "@/lib/categories";
import {
  AVATAR_ICON_NAMES,
  CATEGORY_NAME_MAX,
  type Category,
  isCategoryColor,
  isCategoryIcon,
  SWATCHES,
} from "@/lib/category";

const id = z.string().min(1).max(100);
const icon = z
  .string()
  .refine(isCategoryIcon, `Use one of ${AVATAR_ICON_NAMES.join(", ")}.`)
  .nullable()
  .describe(
    `The icon on its card: ${AVATAR_ICON_NAMES.join(", ")}, or null to pick one from the name.`,
  );
const name = z.string().trim().min(1).max(CATEGORY_NAME_MAX);
const color = z
  .string()
  .refine(isCategoryColor, "Use #rrggbb.")
  .nullable()
  .describe(
    `The category's colour as #rrggbb, or null for none. The app's set: ${SWATCHES.map((s) => `${s.label} ${s.value}`).join(", ")}.`,
  );
const names = z.array(name).max(20);

const kind = z.enum(["reminder"]);

const REMINDERS_URL = "/app/reminders";

const shown = (c: Category) => ({
  id: c.id,
  name: c.name,
  color: c.color,
  icon: c.icon ?? null,
});

/** The user's category ids for these names, matching any case. */
async function idsNamed(userId: string, wanted: string[]) {
  const all = await listCategories(userId);
  const byName = new Map(all.map((c) => [c.name.toLowerCase(), c.id]));
  return wanted.flatMap((n) => byName.get(n.trim().toLowerCase()) ?? []);
}

/**
 * Server-only: the assistant's tools for categories, the user's own labels
 * on reminders. Same rules as the picker in the app.
 */
export function categoryTools(userId: string) {
  return {
    list_categories: tool({
      description:
        "List the user's categories (their own labels for reminders, picked from the Category button under a title), in their order, with how many items each holds.",
      inputSchema: z.object({}),
      execute: async () => {
        const rows = await listCategories(userId);
        return rows.map((c) => ({ ...shown(c), items: c.count }));
      },
    }),

    list_category_items: tool({
      description: "List the reminders in one category, by its id or name.",
      inputSchema: z.object({
        category: z.string().min(1).max(100).describe("Its id or name."),
      }),
      execute: async ({ category }) => {
        const [named] = await idsNamed(userId, [category]);
        const found = await listCategoryItems(userId, named ?? category);
        if (!found) return { error: "No category with that id or name." };
        return {
          category: shown(found.category),
          items: found.items.map((item) => ({
            ...item,
            url: REMINDERS_URL,
          })),
        };
      },
    }),

    categorize_items: tool({
      description:
        "Put one or more reminders into categories and/or take them out, by category name. Names that don't exist yet are made. A reminder that repeats is categorised as a whole series. Returns each item's categories after the change.",
      inputSchema: z.object({
        items: z.array(z.object({ kind, id })).min(1).max(BATCH_MAX),
        add: names.optional().describe("Category names to add."),
        remove: names.optional().describe("Category names to remove."),
      }),
      execute: async ({ items, add = [], remove = [] }) => {
        if (!add.length && !remove.length) {
          return { error: "Give categories to add or remove." };
        }
        const made = await categoryIdsFor(userId, add);
        const removeIds = await idsNamed(userId, remove);
        const result = await eachItem(
          items,
          (item) => `${item.kind}:${item.id}`,
          async ({ kind: itemKind, id: itemId }) => {
            const changed = await changeItemCategories(
              userId,
              itemKind,
              itemId,
              { add: made.ids, remove: removeIds },
            );
            if (!changed) return { error: `No ${itemKind} with that id.` };
            return {
              id: changed.id,
              kind: itemKind,
              title: changed.title,
              categories: changed.categories.map((c) => c.name),
              url: REMINDERS_URL,
            };
          },
        );
        return made.failed.length
          ? { ...result, categoriesNotMade: made.failed }
          : result;
      },
    }),

    item_categories: tool({
      description: "Read the categories on one or more reminders.",
      inputSchema: z.object({
        items: z.array(z.object({ kind, id })).min(1).max(BATCH_MAX),
      }),
      execute: async ({ items }) => {
        const out = [];
        for (const itemKind of ["reminder"] as const) {
          const ids = items
            .filter((item) => item.kind === itemKind)
            .map((item) => item.id);
          if (!ids.length) continue;
          const found = await categoriesOf(userId, itemKind, ids);
          for (const itemId of ids) {
            const key = itemKind === "reminder" ? itemId.split("@")[0] : itemId;
            out.push({
              kind: itemKind,
              id: itemId,
              categories: (found.get(key) ?? []).map((c) => c.name),
            });
          }
        }
        return out;
      },
    }),

    create_categories: tool({
      description:
        "Add one or more categories. Without a colour each takes the next one in the app's set. A name that exists already (any case) returns that one.",
      inputSchema: z.object({
        categories: z
          .array(
            z.object({ name, color: color.optional(), icon: icon.optional() }),
          )
          .min(1)
          .max(BATCH_MAX),
      }),
      execute: async ({ categories }) =>
        eachItem(
          categories,
          (c) => c.name.toLowerCase(),
          async (c) => {
            const created = await createCategory(userId, c);
            if ("error" in created) return { error: created.error };
            return { ...shown(created), title: created.name };
          },
        ),
    }),

    update_categories: tool({
      description:
        "Rename, recolour or change the icon of one or more categories. Items keep them.",
      inputSchema: z.object({
        categories: z
          .array(
            z.object({
              id,
              name: name.optional().describe("The new name."),
              color: color.optional(),
              icon: icon.optional(),
            }),
          )
          .min(1)
          .max(BATCH_MAX),
      }),
      execute: async ({ categories }) =>
        eachItem(
          categories,
          (c) => c.id,
          async ({ id: categoryId, ...change }) => {
            const updated = await updateCategory(userId, categoryId, change);
            if ("error" in updated) return { error: updated.error };
            return { ...shown(updated), title: updated.name };
          },
        ),
    }),

    delete_categories: tool({
      description:
        "Delete one or more categories. Their reminders stay; they only leave the category. Can't be undone. The user is asked to confirm once for the whole batch.",
      inputSchema: z.object({
        ids: batchIds(id),
        titles: z
          .array(z.string().max(300))
          .max(BATCH_MAX)
          .describe(
            "Their names, in the same order as ids, shown to the user when confirming.",
          ),
      }),
      execute: async ({ ids }) =>
        eachItem(
          ids,
          (categoryId) => categoryId,
          async (categoryId) => {
            const removed = await deleteCategory(userId, categoryId);
            if (!removed) return { error: "No category with that id." };
            return { id: removed.id, title: removed.name };
          },
        ),
    }),
  };
}
