"use client";

import { MoreHorizontalIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { type SwipeAction, SwipeLayer } from "@/components/app/swipe-row";
import { Button } from "@/components/ui/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

/** One action on a list row, shown in both its right-click and ⋯ menus. */
export type MenuAction = {
  label: string;
  icon: ReactNode;
  run: () => void;
  shortcut?: string;
  /** Red, after a separator. */
  destructive?: boolean;
};

/** One row action, rendered into either the right-click or the ⋯ menu. */
export function MenuEntry({
  action,
  kind,
}: {
  action: MenuAction;
  kind: "context" | "dropdown";
}) {
  const [Item, Separator, Shortcut] =
    kind === "context"
      ? [ContextMenuItem, ContextMenuSeparator, ContextMenuShortcut]
      : [DropdownMenuItem, DropdownMenuSeparator, DropdownMenuShortcut];
  return (
    <>
      {action.destructive ? <Separator /> : null}
      <Item
        variant={action.destructive ? "destructive" : "default"}
        className="min-h-10 rounded-lg font-medium md:min-h-9"
        onClick={action.run}
      >
        {action.icon}
        {action.label}
        {action.shortcut ? (
          <Shortcut className="hidden md:inline">{action.shortcut}</Shortcut>
        ) : null}
      </Item>
    </>
  );
}

/**
 * A list row: `render` (the row element, e.g. `<li>`) opens `actions` on
 * right-click or a long press, and on touch screens slides sideways to show
 * `swipe` buttons. `className` lays out the row's content; match the open
 * menu with `in-data-popup-open:`.
 */
export function RowContextMenu({
  actions,
  swipe,
  render,
  className,
  children,
}: {
  actions: MenuAction[];
  swipe?: { leading?: SwipeAction[]; trailing?: SwipeAction[] };
  render: ReactElement;
  className?: string;
  children: ReactNode;
}) {
  return (
    <ContextMenu>
      <ContextMenuTrigger
        render={render}
        // A long press opens this menu, not the browser's link callout.
        className="relative overflow-hidden [-webkit-touch-callout:none]"
      >
        <SwipeLayer
          leading={swipe?.leading}
          trailing={swipe?.trailing}
          className={className}
        >
          {children}
        </SwipeLayer>
      </ContextMenuTrigger>
      <ContextMenuContent className="w-56 rounded-2xl p-1.5">
        {actions.map((action) => (
          <MenuEntry key={action.label} action={action} kind="context" />
        ))}
      </ContextMenuContent>
    </ContextMenu>
  );
}

/** The ⋯ button on a list row, with the same actions as its right-click. */
export function RowMenuButton({
  actions,
  label,
  className,
}: {
  actions: MenuAction[];
  /** Accessible name, e.g. "Actions for Groceries". */
  label: string;
  className?: string;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className={cn(
              "size-10 shrink-0 rounded-full text-muted-foreground hover:text-foreground aria-expanded:text-foreground md:size-8",
              className,
            )}
            aria-label={label}
          />
        }
      >
        <MoreHorizontalIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56 rounded-2xl p-1.5">
        {actions.map((action) => (
          <MenuEntry key={action.label} action={action} kind="dropdown" />
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
