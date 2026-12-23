/**
 * Categories as the browser and server both see them: the shape, the colour
 * set and the limits. The database side is in `categories.ts`.
 */

/** A fixed set of icons a reminder or category can show (`icon:<name>`). */
export const AVATAR_ICON_NAMES = [
  "bell",
  "phone",
  "mail",
  "cart",
  "briefcase",
  "home",
  "car",
  "plane",
  "heart",
  "pill",
  "dumbbell",
  "book",
  "music",
  "gift",
  "wallet",
  "utensils",
  "star",
  "flag",
] as const;

/** What a category can hold. Reminders only, since Rewind keeps nothing else. */
export type CategoryKind = "reminder";

export type Category = {
  id: string;
  name: string;
  /** `#rrggbb`; null is neutral. */
  color: string | null;
  /** A name from `AVATAR_ICON_NAMES`; null or absent picks one from the name. */
  icon?: string | null;
};

export function isCategoryIcon(value: string) {
  return (AVATAR_ICON_NAMES as readonly string[]).includes(value);
}

export const CATEGORY_NAME_MAX = 40;
/** Most categories one user keeps. */
export const CATEGORIES_MAX = 100;

/** Preset colours, shared with reminder avatars. */
export const SWATCHES = [
  { value: "#ef4444", label: "Red" },
  { value: "#f97316", label: "Orange" },
  { value: "#eab308", label: "Yellow" },
  { value: "#22c55e", label: "Green" },
  { value: "#14b8a6", label: "Teal" },
  { value: "#3b82f6", label: "Blue" },
  { value: "#8b5cf6", label: "Violet" },
  { value: "#ec4899", label: "Pink" },
  { value: "#64748b", label: "Slate" },
] as const;

const HEX = /^#[0-9a-f]{6}$/i;

export function isCategoryColor(value: string) {
  return HEX.test(value);
}

/** Category ids as a stable key, to tell when a set has changed. */
export function categoryKey(list: { id: string }[]) {
  return list
    .map((c) => c.id)
    .sort()
    .join();
}

/**
 * What to add and remove to go from one set to another. Sending only this,
 * not the whole set, keeps categories someone else added meanwhile (the
 * assistant, another tab).
 */
export function categoryDiff(
  before: { id: string }[],
  after: { id: string }[],
) {
  const had = new Set(before.map((c) => c.id));
  const has = new Set(after.map((c) => c.id));
  return {
    add: [...has].filter((id) => !had.has(id)),
    remove: [...had].filter((id) => !has.has(id)),
  };
}

/** The colour a new category gets: the next swatch after the ones in use. */
export function nextSwatch(taken: number) {
  return SWATCHES[taken % SWATCHES.length].value;
}
