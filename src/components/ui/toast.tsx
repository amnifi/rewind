"use client";

import {
  type GooeyPromiseData,
  GooeyToaster,
  type GooeyToastOptions,
  gooeyToast,
} from "goey-toast";
import "goey-toast/styles.css";
import { unstable_rethrow } from "next/navigation";
import { useTheme } from "@/components/theme-toggle";

type ToastOptions = GooeyToastOptions;

// Colours come from tokens in globals.css (`.gooey-*` overrides), so the
// blob follows the theme without passing fill/border per toast.
function Toaster() {
  const { theme } = useTheme();

  return (
    <GooeyToaster
      position="top-right"
      theme={theme}
      preset="smooth"
      closeButton="top-right"
      showTimestamp={false}
      visibleToasts={3}
      maxQueue={5}
    />
  );
}

/** Copy text and confirm it; falls back to an error toast when the
 * clipboard is blocked (insecure origin, denied permission). Resolves to
 * whether the copy worked, so callers can flip a "Copied" state. */
async function copied(text: string, label = "Copied to clipboard") {
  try {
    await navigator.clipboard.writeText(text);
    gooeyToast.success(label);
    return true;
  } catch {
    gooeyToast.error("Couldn't copy", {
      description: "Your browser blocked clipboard access.",
    });
    return false;
  }
}

/** Neutral toast with an Undo action for reversible destructive actions. */
function undoable(
  title: string,
  { onUndo, ...options }: ToastOptions & { onUndo: () => void },
) {
  return gooeyToast(title, {
    duration: 6000,
    showProgress: true,
    action: { label: "Undo", onClick: onUndo, successLabel: "Restored" },
    ...options,
  });
}

/** Error toast for a failed action, with an optional Retry button. */
function failed(
  title: string,
  error?: unknown,
  { onRetry, ...options }: ToastOptions & { onRetry?: () => void } = {},
) {
  return gooeyToast.error(title, {
    description: errorMessage(error),
    action: onRetry ? { label: "Retry", onClick: onRetry } : undefined,
    ...options,
  });
}

/** Move an item to Trash with an Undo toast. The trash actions redirect on
 * success (which rejects with a navigation error the router handles), so the
 * toast goes up first and is swapped for an error if the call comes back. */
async function trashed({
  kind,
  trash,
  restore,
}: {
  kind: "note" | "doc";
  trash: () => Promise<unknown>;
  restore: () => Promise<unknown>;
}) {
  const id = undoable("Moved to Trash", {
    onUndo: async () => {
      try {
        if ((await restore()) === false) gooeyToast.error("Couldn't restore");
      } catch (error) {
        failed("Couldn't restore", error);
      }
    },
  });
  try {
    if ((await trash()) === false) {
      // dismiss + new toast: update() can't drop the Undo action.
      gooeyToast.dismiss(id);
      gooeyToast.error("Couldn't move to Trash", {
        description: `Only the author can move this ${kind} to Trash.`,
      });
    }
  } catch (error) {
    unstable_rethrow(error);
    gooeyToast.dismiss(id);
    failed("Couldn't move to Trash", error);
  }
}

/** Run a star toggle and report the outcome. `toggle` resolves to the new
 * starred state; staying unstarred after a star means no access. */
async function starred({
  kind,
  wasStarred,
  toggle,
}: {
  kind: "note" | "doc";
  wasStarred: boolean;
  toggle: () => Promise<boolean>;
}) {
  try {
    const now = await toggle();
    if (!wasStarred && !now) gooeyToast.error(`Couldn't pin this ${kind}`);
    else gooeyToast.success(now ? "Pinned" : "Unpinned");
  } catch (error) {
    unstable_rethrow(error);
    failed(wasStarred ? "Couldn't unpin" : "Couldn't pin", error);
  }
}

/** goey-toast keeps a promise toast open forever when only some phases have
 * a description; a default display time makes every phase auto-close. */
function promise<T>(promise: Promise<T>, data: GooeyPromiseData<T>) {
  return gooeyToast.promise(promise, {
    ...data,
    timing: { displayDuration: 4000, ...data.timing },
  });
}

function errorMessage(error: unknown) {
  if (typeof error === "string") return error;
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object" && "message" in error) {
    const { message } = error as { message?: unknown };
    if (typeof message === "string") return message;
  }
  return undefined;
}

const toast = Object.assign(
  (title: string, options?: ToastOptions) => gooeyToast(title, options),
  {
    success: gooeyToast.success,
    error: gooeyToast.error,
    warning: gooeyToast.warning,
    info: gooeyToast.info,
    promise,
    update: gooeyToast.update,
    dismiss: gooeyToast.dismiss,
    copied,
    undoable,
    failed,
    trashed,
    starred,
  },
);

export { Toaster, errorMessage, toast };
export type { ToastOptions };
