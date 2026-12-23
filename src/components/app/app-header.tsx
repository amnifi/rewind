"use client";

import { SearchIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCommandMenu } from "@/components/app/command-menu";
import { findPhoneNavItem, hueClass } from "@/components/app/nav-config";
import { OrgSwitcher } from "@/components/app/org-switcher";
import { LogoMark } from "@/components/logo";
import { cn } from "@/lib/utils";

/**
 * The phone bar on top of every app page, glass over the content like
 * iOS: the logo (home), the section's name, the workspace switcher, a
 * search button that opens quick search, and the account (which also
 * holds Settings and Admin). Desktop has the rail instead, so this hides from
 * `md` up. Its height is `--header-height`, which sticky bars below it
 * offset by.
 */
export function AppHeader({ userMenu }: { userMenu: React.ReactNode }) {
  const pathname = usePathname();
  const { setOpen: openSearch } = useCommandMenu();
  const current = findPhoneNavItem(pathname);

  return (
    <header className="sticky top-0 z-30 flex h-(--header-height) shrink-0 items-center gap-2 bar-glass pt-[env(safe-area-inset-top)] pr-[max(--spacing(2.5),env(safe-area-inset-right))] pl-[max(--spacing(3),env(safe-area-inset-left))] md:hidden">
      <Link
        href="/app"
        aria-label="Home"
        className="pressable grid size-10 shrink-0 place-items-center rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
      >
        <LogoMark className="size-8" />
      </Link>
      <span
        key={current?.href}
        className={cn(
          "flex min-w-0 flex-1 animate-fade items-center gap-2",
          hueClass[current?.hue ?? "primary"],
        )}
      >
        <span className="truncate text-lg font-extrabold tracking-tight">
          {current?.label ?? "Rewind"}
        </span>
      </span>
      <OrgSwitcher compact />
      <button
        type="button"
        onClick={() => openSearch(true)}
        aria-label="Search"
        className="pressable grid size-10 shrink-0 place-items-center rounded-full bg-muted text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/40 [&_svg]:size-4.5"
      >
        <SearchIcon aria-hidden="true" />
      </button>
      {userMenu}
    </header>
  );
}
