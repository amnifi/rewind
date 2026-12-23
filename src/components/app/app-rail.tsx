"use client";

import { PanelLeftOpenIcon, PlusIcon, SearchIcon } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useCommandMenu, useShortcut } from "@/components/app/command-menu";
import { CreateSheet } from "@/components/app/create-sheet";
import {
  adminHome,
  hueClass,
  type NavItem,
  settingsHome,
} from "@/components/app/nav-config";
import { useIsAdmin, useRailItems } from "@/components/app/use-nav";
import { LogoMark } from "@/components/logo";
import { useSidebar } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";

const railButtonClass =
  "pressable group/rail flex w-full flex-col items-center gap-1 rounded-2xl py-1 text-[0.6875rem] font-bold outline-none focus-visible:ring-3 focus-visible:ring-ring/40";

const railIconClass =
  "relative grid h-9 w-12 place-items-center rounded-full transition-colors duration-(--motion-fast) [&_svg]:size-5";

/**
 * The desktop rail: the compact stand-in for the sidebar while ⌘B has it
 * hidden (globals.css hides the rail and zeroes `--rail-width` while the
 * sidebar is open). Logo, Create and Search on top, then Home, Revise,
 * Cycle and the Assistant with their labels; Show sidebar, Admin (admins
 * only), Settings and the account at the foot. The current section gets a
 * pill that slides between rows and its icon fills in its own colour.
 */
export function AppRail({
  badges,
  userMenu,
}: {
  /** Count badges streamed in by the layout, by section href; each draws
   * itself with `railBadgeClass`, or nothing when there is nothing to count. */
  badges: Partial<Record<string, React.ReactNode>>;
  userMenu: React.ReactNode;
}) {
  const pathname = usePathname();
  const [creating, setCreating] = useState(false);
  const { setOpen: openSearch } = useCommandMenu();
  const { toggleSidebar } = useSidebar();
  const admin = useIsAdmin();
  const visibleRailItems = useRailItems();
  const searchShortcut = useShortcut("K");
  const panelShortcut = useShortcut("B");

  return (
    <>
      <nav
        aria-label="Main"
        data-slot="app-rail"
        className="fixed inset-y-0 left-0 z-20 hidden w-(--rail-width) flex-col items-center gap-1 border-r bg-background pt-[max(--spacing(3),env(safe-area-inset-top))] pr-2 pb-[max(--spacing(3),env(safe-area-inset-bottom))] pl-[calc(--spacing(2)+env(safe-area-inset-left))] md:flex"
      >
        <Link
          href="/app"
          aria-label="Home"
          className="pressable mb-2 grid size-11 place-items-center rounded-2xl outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
        >
          <LogoMark className="size-9 transition-transform duration-(--motion-base) ease-spring hover:-rotate-6" />
        </Link>
        <button
          type="button"
          onClick={() => setCreating(true)}
          aria-label="Create"
          aria-haspopup="dialog"
          title="Create revision"
          className="pressable grid size-12 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-glow outline-none hover:bg-primary/90 focus-visible:ring-3 focus-visible:ring-ring/50 [&_svg]:size-6"
        >
          <PlusIcon
            aria-hidden="true"
            className={cn(
              "transition-transform duration-(--motion-base) ease-spring",
              creating && "rotate-45",
            )}
          />
        </button>
        <button
          type="button"
          onClick={() => openSearch(true)}
          className={cn(railButtonClass, "mt-1 text-muted-foreground")}
          title={`Search (${searchShortcut})`}
        >
          <span
            className={cn(
              railIconClass,
              "group-hover/rail:bg-muted group-hover/rail:text-foreground",
            )}
          >
            <SearchIcon aria-hidden="true" />
          </span>
          Search
        </button>

        <div
          aria-hidden="true"
          className="my-1.5 h-px w-8 shrink-0 bg-border"
        />

        <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-1 overflow-y-auto overscroll-contain [scrollbar-width:none]">
          {visibleRailItems.map((item) => (
            <RailLink
              key={item.href}
              item={item}
              active={item.match(pathname)}
              badge={badges[item.href]}
            />
          ))}
        </div>

        <button
          type="button"
          onClick={toggleSidebar}
          aria-label="Show sidebar"
          title={`Show sidebar (${panelShortcut})`}
          className={cn(railButtonClass, "text-muted-foreground")}
        >
          <span
            className={cn(
              railIconClass,
              "group-hover/rail:bg-muted group-hover/rail:text-foreground",
            )}
          >
            <PanelLeftOpenIcon aria-hidden="true" />
          </span>
        </button>
        {admin ? (
          <RailLink
            item={adminHome}
            active={adminHome.match(pathname)}
            iconOnly
          />
        ) : null}
        <RailLink
          item={settingsHome}
          active={settingsHome.match(pathname)}
          iconOnly
        />
        <div className="mt-1">{userMenu}</div>
      </nav>
      <CreateSheet open={creating} onOpenChange={setCreating} />
    </>
  );
}

function RailLink({
  item,
  active,
  badge,
  iconOnly,
}: {
  item: NavItem;
  active: boolean;
  badge?: React.ReactNode;
  /** Settings: an icon with an accessible name, no caption. */
  iconOnly?: boolean;
}) {
  const label = item.shortLabel ?? item.label;
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      aria-label={iconOnly ? item.label : undefined}
      title={iconOnly ? item.label : undefined}
      className={cn(
        railButtonClass,
        hueClass[item.hue ?? "primary"],
        active ? "text-foreground" : "text-muted-foreground",
      )}
    >
      <span
        className={cn(
          railIconClass,
          active
            ? "text-hue"
            : "group-hover/rail:bg-muted group-hover/rail:text-foreground",
        )}
      >
        {active ? (
          <motion.span
            layoutId="rail-active"
            aria-hidden="true"
            className="absolute inset-0 rounded-full bg-hue-soft ring-1 ring-hue ring-inset"
          />
        ) : null}
        <item.icon
          aria-hidden="true"
          strokeWidth={active ? 2.25 : 2}
          className={cn(
            "relative transition-transform duration-(--motion-base) ease-spring group-active/rail:scale-90",
            active && "fill-hue-soft",
          )}
        />
        {badge}
      </span>
      {iconOnly ? null : <span className="max-w-full truncate">{label}</span>}
    </Link>
  );
}
