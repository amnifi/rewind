"use client";

import {
  InboxIcon,
  LockKeyholeIcon,
  PanelLeftCloseIcon,
  PlusIcon,
  SearchIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useCommandMenu, useShortcut } from "@/components/app/command-menu";
import { CreateSheet } from "@/components/app/create-sheet";
import { MoreSheet } from "@/components/app/more-sheet";
import {
  adminHome,
  hueClass,
  type NavItem,
  panelSectionOf,
  settingsHome,
} from "@/components/app/nav-config";
import { OrgSwitcher } from "@/components/app/org-switcher";
import {
  AssistantHistoryPanel,
  PanelGroup,
} from "@/components/app/panel-sections";
import { usePanelValue } from "@/components/app/panel-store";
import { useIsAdmin, useRailItems } from "@/components/app/use-nav";
import { LogoMark } from "@/components/logo";
import { Kbd } from "@/components/ui/kbd";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";

/** What Home and Revise publish for the sidebar's Categories group. */
export type SidebarCategories = {
  /** The picked category, or the all/uncategorized keys. */
  scope: string;
  /** Each link is the page's own URL with only the category changed. */
  all: { id: string; count: number; href: string };
  items: {
    id: string;
    href: string;
    name: string;
    color: string | null;
    count: number;
    uncategorized?: boolean;
  }[];
};

export const SIDEBAR_CATEGORIES = "sidebar:categories";

/**
 * The desktop sidebar, like a Mac app's: one rounded panel on the grouped
 * fill with the logo, New revision and Hide sidebar on top, the workspace
 * switcher and Search, then the sections (Home, Revise, Cycle, Assistant),
 * what the current section adds (Home and Revise: categories; Assistant:
 * New chat and recent chats), and Admin, Settings and the account at the
 * foot. ⌘B hides it, and the icon rail (`app-rail.tsx`) takes its place.
 *
 * On phones it is the More sheet instead (`more-sheet.tsx`).
 */
export function AppSidebar({
  badges = {},
  userMenu,
}: {
  /** Count badges streamed in by the layout, by section href. */
  badges?: Partial<Record<string, React.ReactNode>>;
  userMenu?: React.ReactNode;
}) {
  const pathname = usePathname();
  const { isMobile, setOpenMobile, toggleSidebar } = useSidebar();
  const { setOpen: openSearch } = useCommandMenu();
  const [creating, setCreating] = useState(false);
  const section = panelSectionOf(pathname);
  const searchShortcut = useShortcut("K");
  const panelShortcut = useShortcut("B");
  const items = useRailItems();
  const admin = useIsAdmin();

  // Close the phone sheet once the new page is showing.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs on navigation.
  useEffect(() => {
    setOpenMobile(false);
  }, [pathname, setOpenMobile]);

  if (isMobile) return <MoreSheet pathname={pathname} />;

  return (
    <>
      <Sidebar
        collapsible="offcanvas"
        variant="floating"
        className="*:data-[slot=sidebar-inner]:rounded-[1.25rem] *:data-[slot=sidebar-inner]:bg-muted *:data-[slot=sidebar-inner]:shadow-none *:data-[slot=sidebar-inner]:ring-0"
      >
        <SidebarHeader className="gap-2 px-2.5 pt-3 pb-1">
          <div className="flex items-center gap-1">
            <Link
              href="/app"
              className="pressable mr-auto flex h-9 items-center gap-2 rounded-xl px-1.5 outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
            >
              <LogoMark className="size-7" />
              <span className="text-[0.9375rem] font-extrabold tracking-tight">
                Rewind
              </span>
            </Link>
            <button
              type="button"
              onClick={() => setCreating(true)}
              aria-label="New revision"
              aria-haspopup="dialog"
              title="New revision"
              className="pressable grid size-8 place-items-center rounded-full bg-primary text-primary-foreground shadow-glow outline-none hover:bg-primary/90 focus-visible:ring-3 focus-visible:ring-ring/50 [&_svg]:size-4.5"
            >
              <PlusIcon
                aria-hidden="true"
                strokeWidth={2.75}
                className={cn(
                  "transition-transform duration-(--motion-base) ease-spring",
                  creating && "rotate-45",
                )}
              />
            </button>
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label="Hide sidebar"
              title={`Hide sidebar (${panelShortcut})`}
              className="pressable grid size-8 place-items-center rounded-full text-muted-foreground outline-none hover:bg-foreground/6 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 [&_svg]:size-4.5"
            >
              <PanelLeftCloseIcon aria-hidden="true" />
            </button>
          </div>
          {/* Cycle is private health data, outside any workspace. */}
          {section === "cycle" ? null : <OrgSwitcher />}
          <button
            type="button"
            onClick={() => openSearch(true)}
            className="pressable flex h-8.5 min-w-0 items-center gap-2 rounded-xl bg-background px-2.5 text-sm text-muted-foreground ring-1 ring-foreground/6 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40"
          >
            <SearchIcon aria-hidden="true" className="size-4 shrink-0" />
            <span className="flex-1 text-left">Search</span>
            <Kbd>{searchShortcut}</Kbd>
          </button>
        </SidebarHeader>

        <SidebarContent className="gap-0 px-2.5 pb-2">
          <nav aria-label="Main" className="flex flex-col gap-0.5 pt-2">
            {items.map((item) => (
              <SidebarLink
                key={item.href}
                item={item}
                active={item.match(pathname)}
                badge={badges[item.href]}
              />
            ))}
          </nav>
          <div key={section} className="flex animate-fade flex-col">
            {section === "home" ? <CategoriesGroup /> : null}
            {section === "assistant" ? (
              <div className="-mx-1 mt-3">
                <AssistantHistoryPanel />
              </div>
            ) : null}
          </div>
        </SidebarContent>

        <SidebarFooter className="gap-0.5 px-2.5 pt-1 pb-2.5">
          {section === "home" ? (
            <p className="flex min-h-8 items-center gap-2 px-2.5 text-xs text-muted-foreground">
              <LockKeyholeIcon
                aria-hidden="true"
                className="size-3.5 shrink-0"
              />
              Only you can see your revisions
            </p>
          ) : null}
          {admin ? (
            <SidebarLink item={adminHome} active={adminHome.match(pathname)} />
          ) : null}
          <SidebarLink
            item={settingsHome}
            active={settingsHome.match(pathname)}
          />
          {userMenu ? <div className="mt-1">{userMenu}</div> : null}
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>
      <CreateSheet open={creating} onOpenChange={setCreating} />
    </>
  );
}

const rowClass =
  "pressable flex h-8.5 min-w-0 items-center gap-2.5 rounded-xl px-2.5 text-sm outline-none transition-colors duration-(--motion-fast) focus-visible:ring-3 focus-visible:ring-ring/40";

/** A section row: its icon in its own colour, the pick in solid violet. */
function SidebarLink({
  item,
  active,
  badge,
}: {
  item: NavItem;
  active: boolean;
  badge?: React.ReactNode;
}) {
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        rowClass,
        hueClass[item.hue ?? "primary"],
        active
          ? "bg-primary font-semibold text-primary-foreground"
          : "font-medium text-foreground hover:bg-foreground/6",
      )}
    >
      <item.icon
        aria-hidden="true"
        strokeWidth={active ? 2.25 : 2}
        className={cn(
          "size-4.5 shrink-0",
          active ? "fill-primary-foreground/25" : "text-hue",
        )}
      />
      <span className="flex-1 truncate">{item.label}</span>
      {badge}
    </Link>
  );
}

/** Home and Revise: filter by category from the sidebar too. */
function CategoriesGroup() {
  const data = usePanelValue<SidebarCategories>(SIDEBAR_CATEGORIES);
  if (!data || data.items.length === 0) return null;
  const rows = [{ ...data.all, name: "All", color: null }, ...data.items];
  return (
    <PanelGroup label="Categories" className="mt-3 px-0">
      {rows.map((row) => {
        const active = row.id === data.scope;
        return (
          <Link
            key={row.id}
            href={row.href}
            aria-current={active ? "true" : undefined}
            className={cn(
              rowClass,
              "h-8",
              active
                ? "bg-foreground/8 font-semibold"
                : "font-medium hover:bg-foreground/6",
            )}
          >
            {"uncategorized" in row && row.uncategorized ? (
              <InboxIcon
                aria-hidden="true"
                className="size-4 shrink-0 text-muted-foreground"
              />
            ) : (
              <span
                aria-hidden="true"
                className="mx-1 size-2.5 shrink-0 rounded-full bg-primary"
                style={row.color ? { backgroundColor: row.color } : undefined}
              />
            )}
            <span className="flex-1 truncate">{row.name}</span>
            <span className="num text-xs text-muted-foreground">
              {row.count}
            </span>
          </Link>
        );
      })}
    </PanelGroup>
  );
}
