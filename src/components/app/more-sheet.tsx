"use client";

import { ChevronRightIcon, XIcon } from "lucide-react";
import Link from "next/link";
import {
  adminHome,
  cycleItem,
  hueClass,
  type NavItem,
  settingsHome,
} from "@/components/app/nav-config";
import { useCycleVisible } from "@/components/app/nav-visibility";
import { useIsAdmin } from "@/components/app/use-nav";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from "@/components/ui/drawer";
import { useSidebar } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";

/**
 * The phone stand-in for the side panel, opened by the tab bar's More:
 * Cycle, Settings (and Admin).
 */
export function MoreSheet({ pathname }: { pathname: string }) {
  const { openMobile, setOpenMobile } = useSidebar();
  const admin = useIsAdmin();
  const cycleVisible = useCycleVisible();

  return (
    <Drawer open={openMobile} onOpenChange={setOpenMobile} showSwipeHandle>
      <DrawerContent className="rounded-t-3xl pb-[env(safe-area-inset-bottom)]">
        <div className="flex items-center justify-between gap-2 pt-2 pr-3 pl-5">
          <DrawerTitle className="text-xl font-extrabold tracking-tight">
            More
          </DrawerTitle>
          <DrawerClose
            aria-label="Close"
            className="pressable grid size-11 shrink-0 place-items-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/40 [&_svg]:size-5"
          >
            <XIcon aria-hidden="true" />
          </DrawerClose>
        </div>
        <DrawerDescription className="sr-only">
          {cycleVisible ? "Cycle, settings and more." : "Settings and more."}
        </DrawerDescription>

        <div className="flex flex-col gap-5 px-4 pt-2 pb-5">
          {cycleVisible ? (
            <nav aria-label="Sections" className={groupClass}>
              <SheetLink item={cycleItem} active={cycleItem.match(pathname)} />
            </nav>
          ) : null}

          <nav aria-label="Settings" className={groupClass}>
            <SheetLink
              item={settingsHome}
              active={settingsHome.match(pathname)}
            />
            {admin ? (
              <SheetLink item={adminHome} active={adminHome.match(pathname)} />
            ) : null}
          </nav>
        </div>
      </DrawerContent>
    </Drawer>
  );
}

/** An inset grouped list, like iOS Settings. */
const groupClass =
  "flex flex-col divide-y divide-foreground/7 overflow-hidden rounded-3xl bg-muted";

function SheetLink({ item, active }: { item: NavItem; active: boolean }) {
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-h-13 items-center gap-3 px-4 py-2.5 text-[0.9375rem] font-semibold text-foreground outline-none transition-colors hover:bg-foreground/4 focus-visible:bg-foreground/4 focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:ring-inset active:bg-foreground/7",
        item.hue && hueClass[item.hue],
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "grid size-7.5 shrink-0 place-items-center rounded-[0.625rem] [&_svg]:size-4",
          item.hue
            ? "bg-hue-soft text-hue [&_svg]:fill-hue-soft"
            : "bg-secondary text-primary",
        )}
      >
        <item.icon strokeWidth={active ? 2.5 : 2.25} />
      </span>
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
      {active ? (
        <span className="text-[0.8125rem] font-medium text-muted-foreground">
          Current
        </span>
      ) : null}
      <ChevronRightIcon
        aria-hidden="true"
        className="size-4.5 shrink-0 text-muted-foreground/70"
      />
    </Link>
  );
}
