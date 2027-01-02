"use client";

import { ChevronLeftIcon } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { adminItems, type NavItem } from "@/components/app/nav-config";
import { useSettingsItems } from "@/components/app/use-nav";
import type { Tone } from "@/components/brand/tone";
import { SettingsLinkRow } from "@/components/settings/settings-panels";
import { cn } from "@/lib/utils";

const SETTINGS_HUB = "/app/settings";

/** Tile colours for the Settings pages in the phone hub list. */
const pageTones: Record<string, Tone> = {
  "/app/settings/account": "info",
  "/app/settings/cycle": "pink",
  "/app/settings/ai": "violet",
  "/app/settings/team": "indigo",
  "/app/settings/backup": "success",
};

/**
 * How the Settings pages are reached. From `md` up: a segmented control
 * (General, Account, Cycle, AI, Team, Backup) above the page, beside the app's
 * sidebar. On phones the hub lists the pages (`SettingsHubList`) and every
 * other page opens with a back button to it, like iOS Settings.
 */
export function SettingsNav() {
  const pathname = usePathname();
  const hub = pathname === SETTINGS_HUB;

  return (
    <>
      {hub ? null : (
        <Link
          href={SETTINGS_HUB}
          className="pressable -ml-2 flex h-10 items-center gap-0.5 self-start rounded-full pr-3 pl-1 text-[0.9375rem] font-semibold text-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/40 md:hidden"
        >
          <ChevronLeftIcon aria-hidden="true" className="size-5.5" />
          Settings
        </Link>
      )}
      <SegmentedNav
        label="Settings"
        items={useSettingsItems()}
        className="max-md:hidden"
      />
    </>
  );
}

/**
 * The phone hub's list of Settings pages, an iOS-style grouped list with
 * chevrons. General is the hub itself, so it isn't listed.
 */
export function SettingsHubList() {
  return (
    <nav aria-label="Settings pages" className="md:hidden">
      <ul className="flex flex-col divide-y divide-foreground/7 overflow-hidden rounded-3xl bg-muted">
        {useSettingsItems()
          .filter((item) => item.href !== SETTINGS_HUB)
          .map((item) => (
            <li key={item.href}>
              <SettingsLinkRow
                href={item.href}
                icon={item.icon}
                tone={pageTones[item.href] ?? "brand"}
                label={item.shortLabel ?? item.label}
              />
            </li>
          ))}
      </ul>
    </nav>
  );
}

/** The tabs of the Admin area: Users, Server AI and Backups. */
export function AdminNav() {
  return <SegmentedNav label="Admin" items={adminItems} />;
}

/**
 * A Mac-style segmented control of an area's pages: a soft track with a white
 * thumb that slides to the current page. Scrolls sideways if it can't fit.
 */
function SegmentedNav({
  label,
  items,
  className,
}: {
  label: string;
  items: NavItem[];
  className?: string;
}) {
  const pathname = usePathname();
  const activeHref = items.find((item) => item.match(pathname))?.href;

  return (
    <nav
      aria-label={label}
      className={cn(
        "-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0",
        className,
      )}
    >
      <div className="flex w-max gap-0.5 rounded-xl bg-muted p-0.5">
        {items.map((item) => {
          const active = item.href === activeHref;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex h-9 shrink-0 items-center gap-1.5 rounded-[0.625rem] px-3.5 text-sm whitespace-nowrap outline-none focus-visible:ring-3 focus-visible:ring-ring/40 md:h-8 [&_svg]:size-4 [&_svg]:shrink-0",
                active
                  ? "font-semibold text-foreground"
                  : "font-medium text-muted-foreground hover:text-foreground",
              )}
            >
              {active ? (
                <motion.span
                  layoutId={`${label}-tab`}
                  aria-hidden="true"
                  transition={{ type: "spring", duration: 0.3, bounce: 0.15 }}
                  className="absolute inset-0 z-0 rounded-[0.625rem] bg-background shadow-soft ring-1 ring-foreground/5"
                />
              ) : null}
              <item.icon
                aria-hidden="true"
                className={cn(
                  "relative",
                  active ? "text-primary" : "text-muted-foreground",
                )}
              />
              <span className="relative">{item.shortLabel ?? item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
