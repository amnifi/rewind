import {
  ArchiveRestoreIcon,
  BotMessageSquareIcon,
  CalendarDaysIcon,
  ChartColumnIcon,
  CircleCheckIcon,
  CloudUploadIcon,
  DropletIcon,
  HistoryIcon,
  HouseIcon,
  type LucideIcon,
  ServerCogIcon,
  SettingsIcon,
  ShieldCheckIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
  UserRoundIcon,
  UsersRoundIcon,
} from "lucide-react";

/** Section colour: drives `hue-*` (icon, badge, empty-state tint). */
export type NavHue = "primary" | "reminders" | "cycle" | "assistant" | "muted";

/** `hue-*` utility per section; spelled out so Tailwind sees them. */
export const hueClass: Record<NavHue, string> = {
  primary: "hue-primary",
  reminders: "hue-reminders",
  cycle: "hue-cycle",
  assistant: "hue-assistant",
  muted: "hue-muted",
};

export type NavItem = {
  href: string;
  /** Section colour; neutral when omitted. */
  hue?: NavHue;
  label: string;
  /** Fits a rail or tab-bar label; falls back to `label`. */
  shortLabel?: string;
  icon: LucideIcon;
  match: (pathname: string) => boolean;
  /** Only shown to users with the app-wide `admin` role. */
  adminOnly?: boolean;
  /** Only shown when the Cycle section is available to the user. */
  cycleOnly?: boolean;
  /** Personal settings are unavailable to shared-only viewers. */
  ownCycleOnly?: boolean;
};

/** A count on a rail icon, e.g. open reminders, in the section's colour. */
export const railBadgeClass =
  "absolute -top-1 -right-1 grid h-4.5 min-w-4.5 animate-pop place-items-center rounded-full bg-hue px-1 text-[0.625rem] font-extrabold text-background tabular-nums ring-2 ring-background";

export type NavGroup = {
  label: string;
  items: NavItem[];
};

export const homeItem: NavItem = {
  href: "/app",
  label: "Home",
  hue: "primary",
  icon: HouseIcon,
  match: (pathname) => pathname === "/app",
};

const remindersItem: NavItem = {
  href: "/app/reminders",
  label: "Revise",
  hue: "reminders",
  icon: CircleCheckIcon,
  match: (pathname) => pathname.startsWith("/app/reminders"),
};

export const cycleItem: NavItem = {
  href: "/app/cycle",
  label: "Cycle",
  hue: "cycle",
  icon: DropletIcon,
  match: (pathname) => pathname.startsWith("/app/cycle"),
  cycleOnly: true,
};

/** The tabs inside the Cycle section, in reading order. */
export const cycleItems: NavItem[] = [
  {
    href: "/app/cycle",
    label: "Home",
    hue: "cycle",
    icon: DropletIcon,
    match: (pathname) => pathname === "/app/cycle",
  },
  {
    href: "/app/cycle/calendar",
    label: "Calendar",
    hue: "cycle",
    icon: CalendarDaysIcon,
    match: (pathname) => pathname.startsWith("/app/cycle/calendar"),
  },
  {
    href: "/app/cycle/history",
    label: "History",
    hue: "cycle",
    icon: HistoryIcon,
    match: (pathname) => pathname.startsWith("/app/cycle/history"),
  },
  {
    href: "/app/cycle/insights",
    label: "Insights",
    hue: "cycle",
    icon: ChartColumnIcon,
    match: (pathname) => pathname.startsWith("/app/cycle/insights"),
  },
];

export const assistantItem: NavItem = {
  href: "/app/assistant",
  label: "Assistant",
  shortLabel: "Ask AI",
  hue: "assistant",
  icon: BotMessageSquareIcon,
  match: (pathname) => pathname.startsWith("/app/assistant"),
};

/**
 * Admin's old address under Settings. It's rewritten to `/app/admin` (old
 * permanent redirects point there), so nav reads it as the Admin path.
 */
const adminPath = (pathname: string) =>
  pathname.startsWith("/app/settings/admin")
    ? pathname.replace("/app/settings/admin", "/app/admin")
    : pathname;

export const settingsHome: NavItem = {
  href: "/app/settings",
  label: "Settings",
  icon: SettingsIcon,
  match: (pathname) => adminPath(pathname).startsWith("/app/settings"),
};

/** The rail's sections, top to bottom: the places you work in. */
export const railItems: NavItem[] = [
  homeItem,
  remindersItem,
  cycleItem,
  assistantItem,
];

export const navGroups: NavGroup[] = [{ label: "Workspace", items: railItems }];

/** The tabs of the one Settings area, in reading order. */
export const settingsItems: NavItem[] = [
  {
    href: "/app/settings",
    label: "General",
    icon: SlidersHorizontalIcon,
    match: (pathname) => pathname === "/app/settings",
  },
  {
    href: "/app/settings/account",
    label: "Account",
    icon: UserRoundIcon,
    match: (pathname) => pathname.startsWith("/app/settings/account"),
  },
  {
    href: "/app/settings/cycle",
    label: "Cycle settings",
    shortLabel: "Cycle",
    icon: DropletIcon,
    ownCycleOnly: true,
    match: (pathname) => pathname === "/app/settings/cycle",
  },
  {
    href: "/app/settings/ai",
    label: "AI",
    icon: SparklesIcon,
    match: (pathname) => pathname.startsWith("/app/settings/ai"),
  },
  {
    href: "/app/settings/team",
    label: "Team",
    icon: UsersRoundIcon,
    match: (pathname) => pathname.startsWith("/app/settings/team"),
  },
  {
    href: "/app/settings/backup",
    label: "Backup",
    icon: CloudUploadIcon,
    match: (pathname) => pathname.startsWith("/app/settings/backup"),
  },
];

/** The Admin area, for users with the app-wide `admin` role. */
export const adminHome: NavItem = {
  href: "/app/admin",
  label: "Admin",
  icon: ShieldCheckIcon,
  match: (pathname) => adminPath(pathname).startsWith("/app/admin"),
  adminOnly: true,
};

/** The tabs of the Admin area, in reading order. */
export const adminItems: NavItem[] = [
  {
    href: "/app/admin",
    label: "Users",
    icon: ShieldCheckIcon,
    match: (pathname) => adminPath(pathname) === "/app/admin",
    adminOnly: true,
  },
  {
    href: "/app/admin/ai",
    label: "Server AI",
    icon: ServerCogIcon,
    match: (pathname) => adminPath(pathname).startsWith("/app/admin/ai"),
    adminOnly: true,
  },
  {
    href: "/app/admin/backups",
    label: "Backups",
    icon: ArchiveRestoreIcon,
    match: (pathname) => adminPath(pathname).startsWith("/app/admin/backups"),
    adminOnly: true,
  },
];

export const navItems = [...railItems, ...settingsItems, ...adminItems];

/** Phone tab bar: Home (the reminders list) and the Assistant; Cycle
 * follows when the account has it, and Create sits beside the bar. */
export const bottomNavItems = {
  left: [homeItem],
  right: [assistantItem],
};

export function findNavItem(pathname: string) {
  return navItems.find((item) => item.match(pathname));
}

/** The section a phone header names. Settings and Admin pages read as
 * their area, not their tab. */
export function findPhoneNavItem(pathname: string) {
  if (pathname.startsWith("/app/settings")) return settingsHome;
  if (pathname.startsWith("/app/admin")) return adminHome;
  return findNavItem(pathname);
}

/** What the desktop sidebar adds below the sections for a page. */
export type PanelSection =
  "home" | "assistant" | "cycle" | "settings" | "admin";

export function panelSectionOf(pathname: string): PanelSection {
  const [, section] = adminPath(pathname)
    .replace(/^\/app/, "")
    .split("/");
  switch (section) {
    case "assistant":
    case "settings":
    case "admin":
      return section;
    case "cycle":
      // Cycle is private to the user: the sidebar drops the workspace switcher.
      return "cycle";
    default:
      return "home";
  }
}
