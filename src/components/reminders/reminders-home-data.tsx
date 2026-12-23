import { SnoozeSheet } from "@/components/reminders/snooze-sheet";
import { listCategories } from "@/lib/categories";
import { refreshLinksAfterRender } from "@/lib/notes-link-server";
import { REMINDERS_ALL } from "@/lib/reminder-repeat";
import {
  listReminders,
  reminderCategoryIdsIn,
  reminderPageSize,
  remindersBetween,
  snoozeTarget,
} from "@/lib/reminders";
import { getCurrentUser } from "@/lib/session";
import { getActiveSpace } from "@/lib/space";
import { RemindersHome } from "./reminders-home";

type Params = Promise<Record<string, string | string[] | undefined>>;

/** Loads Home or the Reminders page; request-bound, so behind `<Suspense>`. */
/** "2026-11" from `?month=`, or the current month (UTC) when unset. */
function monthOf(value: string | string[] | undefined) {
  if (typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value)) {
    return value;
  }
  return new Date().toISOString().slice(0, 7);
}

/**
 * The span a month's grid can show (whole weeks either side), with a day
 * of slack for any time zone; the browser sorts times into its own days.
 */
function monthRange(month: string) {
  const [year, number] = month.split("-").map(Number);
  const day = 86_400_000;
  return {
    from: new Date(Date.UTC(year, number - 1, 1) - 8 * day),
    to: new Date(Date.UTC(year, number, 1) + 15 * day),
  };
}

export async function RemindersHomeData({
  searchParams,
  home = false,
  calendar = false,
}: {
  searchParams: Params;
  home?: boolean;
  /** The month calendar, `?month=2026-11`, instead of the lists. */
  calendar?: boolean;
}) {
  const [user, space, params] = await Promise.all([
    getCurrentUser(),
    getActiveSpace(),
    searchParams,
  ]);
  // Titles refresh after this response; the next visit shows them.
  refreshLinksAfterRender(user.id);
  const notesUrl = process.env.NOTES_URL || null;
  const category =
    typeof params.category === "string" && params.category.length <= 100
      ? params.category
      : REMINDERS_ALL;
  // A reminder notification's tap: `?snooze=<row key>`.
  const snooze =
    typeof params.snooze === "string" && params.snooze.length <= 100
      ? params.snooze
      : null;
  const month = calendar ? monthOf(params.month) : null;
  const range = month ? monthRange(month) : null;
  const [{ open, done, doneMore }, categories, usedHere, target, times] =
    await Promise.all([
      listReminders(user.id, space, {
        doneLimit: reminderPageSize(params.done),
        firstOfSeries: true,
        doneCategory: category,
      }),
      listCategories(user.id),
      reminderCategoryIdsIn(user.id, space),
      snooze ? snoozeTarget(user.id, snooze) : null,
      range ? remindersBetween(user.id, space, range.from, range.to) : null,
    ]);
  return (
    <>
      <RemindersHome
        open={open}
        done={done}
        doneMore={doneMore}
        // Empty ones and ones with reminders in this space; a label only
        // used on notes, docs or another space's reminders has no card here.
        categories={categories
          .filter((c) => usedHere.has(c.id) || c.count === 0)
          .map(({ id, name, color, icon }) => ({ id, name, color, icon }))}
        home={home}
        notesUrl={notesUrl}
        calendar={month && times ? { month, rows: times.items } : undefined}
      />
      <SnoozeSheet
        target={target}
        requested={snooze !== null}
        notesUrl={notesUrl}
      />
    </>
  );
}
