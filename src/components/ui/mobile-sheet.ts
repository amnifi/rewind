/**
 * Phones (below `md`): anchored popups (dropdown and context menus, popovers)
 * dock to the bottom of the screen as a sheet, like a drawer, instead of
 * floating next to their trigger. Desktop is untouched. The `!` overrides
 * the inline coordinates the positioner writes.
 */
export const mobileSheetPositioner =
  "max-md:fixed! max-md:inset-x-0! max-md:top-auto! max-md:bottom-0! max-md:transform-none!";

export const mobileSheetPopup =
  "max-md:max-h-[calc(100dvh-6rem)]! max-md:w-full! max-md:min-w-0! max-md:origin-bottom! max-md:rounded-t-2xl! max-md:rounded-b-none! max-md:border-t max-md:p-2! max-md:pb-[calc(--spacing(2)+env(safe-area-inset-bottom))]! max-md:shadow-none! max-md:ring-0! max-md:duration-(--motion-base)! max-md:ease-out! max-md:[--tw-enter-translate-x:0]! max-md:[--tw-exit-translate-x:0]! max-md:data-open:zoom-in-100! max-md:data-open:fade-in-100! max-md:data-open:slide-in-from-bottom! max-md:data-closed:zoom-out-100! max-md:data-closed:fade-out-100! max-md:data-closed:slide-out-to-bottom!";

/** The dimmed page behind a phone sheet; hidden from `md` up. */
export const mobileSheetBackdrop =
  "fixed inset-0 z-50 bg-black/25 duration-(--motion-base) ease-out dark:bg-black/70 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0 md:hidden";

/** Menu rows tall enough to tap on phones. */
export const mobileSheetItem = "max-md:min-h-10 max-md:text-base";
