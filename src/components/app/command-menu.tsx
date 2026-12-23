"use client";

import { Command as CommandPrimitive } from "cmdk";
import {
  CornerDownLeftIcon,
  MoonIcon,
  PlusIcon,
  SearchIcon,
  SearchXIcon,
  SunIcon,
  XIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useInBrowser } from "@/components/ago";
import { hueClass } from "@/components/app/nav-config";
import { useNavItems } from "@/components/app/use-nav";
import { useTheme } from "@/components/theme-toggle";
import { CommandDialog } from "@/components/ui/command";
import { Kbd } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";

type CommandMenuState = {
  open: boolean;
  setOpen: (open: boolean) => void;
  /** Opens the palette. */
  show: () => void;
};

const CommandMenuContext = createContext<CommandMenuState | null>(null);

export function useCommandMenu() {
  const context = useContext(CommandMenuContext);
  if (!context) {
    throw new Error("useCommandMenu must be used within CommandMenuProvider");
  }
  return context;
}

/** Holds the palette's open state so the top bar, sidebar and bottom nav can
 * all open it, and binds the app-wide keys: ⌘K / Ctrl+K and ⌘O / Ctrl+O
 * (jump to a page or run an action), ⌘⌥N / Ctrl+Alt+N (new revision) and
 * ⌘⌥T / Ctrl+Alt+T (Reminders). Browsers keep Ctrl+N and Ctrl+T for
 * themselves, hence Alt. */
export function CommandMenuProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.shiftKey) return;
      // `code`, not `key`: Alt changes the typed character on a Mac.
      const code = event.code;
      if (!event.altKey && (code === "KeyK" || code === "KeyO")) {
        event.preventDefault();
        setOpen((value) => (code === "KeyO" ? true : !value));
      } else if (event.altKey && code === "KeyN") {
        event.preventDefault();
        setOpen(false);
        router.push("/app/reminders?new=1");
      } else if (event.altKey && code === "KeyT") {
        event.preventDefault();
        setOpen(false);
        router.push("/app/reminders");
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [router]);

  const value = useMemo(
    () => ({ open, setOpen, show: () => setOpen(true) }),
    [open],
  );

  return (
    <CommandMenuContext value={value}>
      {children}
      <CommandMenu />
    </CommandMenuContext>
  );
}

const rowClass =
  "group/row flex min-h-12 cursor-default items-center gap-3 rounded-xl px-2.5 py-2 text-sm outline-none select-none data-selected:bg-primary/10 md:min-h-11";
const groupClass =
  "px-1 pb-1 **:[[cmdk-group-heading]]:px-2.5 **:[[cmdk-group-heading]]:pt-3 **:[[cmdk-group-heading]]:pb-1.5 **:[[cmdk-group-heading]]:text-[11px] **:[[cmdk-group-heading]]:font-extrabold **:[[cmdk-group-heading]]:tracking-wide **:[[cmdk-group-heading]]:text-muted-foreground **:[[cmdk-group-heading]]:uppercase";
/** A duotone icon tile in a section's hue (set `hue-*` beside it). */
const tileClass =
  "grid size-8 shrink-0 place-items-center rounded-xl bg-hue-soft text-hue [&_svg]:size-4 [&_svg]:fill-hue-soft";

function EnterHint() {
  return (
    <Kbd className="hidden group-data-selected/row:sm:inline-flex">
      <CornerDownLeftIcon />
    </Kbd>
  );
}

function CommandMenu() {
  const router = useRouter();
  const { open, setOpen } = useCommandMenu();
  const { theme, setTheme } = useTheme();
  const navItems = useNavItems();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState("");

  const q = query.trim();
  const needle = q.toLowerCase();
  const pages = navItems.filter(
    (item) => !needle || item.label.toLowerCase().includes(needle),
  );
  const themeLabel = `Switch to ${theme === "dark" ? "light" : "dark"} theme`;
  const actionDefs = [
    { id: "new-revision", label: "New revision" },
    { id: "theme", label: themeLabel },
  ].filter((a) => !needle || a.label.toLowerCase().includes(needle));

  const order = [
    ...actionDefs.map((a) => `act:${a.id}`),
    ...pages.map((p) => `page:${p.href}`),
  ];
  const orderKey = order.join("|");
  const [seenOrder, setSeenOrder] = useState("");
  // Only a changed list moves the highlight back to its first row.
  if (seenOrder !== orderKey) {
    setSeenOrder(orderKey);
    setActive(order[0] ?? "");
  }

  function run(action: () => void) {
    setOpen(false);
    action();
  }

  const actionIcon = (id: string) =>
    id === "theme" ? (
      theme === "dark" ? (
        <SunIcon />
      ) : (
        <MoonIcon />
      )
    ) : (
      <PlusIcon />
    );

  function runAction(id: string) {
    run(() => {
      if (id === "new-revision") router.push("/app/reminders?new=1");
      else setTheme(theme === "dark" ? "light" : "dark");
    });
  }

  return (
    <CommandDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
      title="Search"
      description="Jump to a page or run an action"
      className="top-3 h-[min(28rem,calc(100dvh-1.5rem))] gap-0 rounded-3xl! p-0 shadow-float sm:top-20 sm:max-w-xl lg:top-24"
    >
      <CommandPrimitive
        shouldFilter={false}
        loop
        value={active}
        onValueChange={setActive}
        label="Search"
        className="flex size-full min-h-0 flex-col overflow-hidden rounded-3xl bg-popover text-popover-foreground"
      >
        <div className="flex h-15 shrink-0 items-center gap-3 border-b px-4 sm:h-16 sm:px-5">
          <span
            aria-hidden="true"
            className="grid size-8 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"
          >
            <SearchIcon className="size-4" />
          </span>
          <CommandPrimitive.Input
            value={query}
            onValueChange={setQuery}
            name="search"
            autoComplete="off"
            spellCheck={false}
            placeholder="Jump to a page or run an action…"
            className="min-w-0 flex-1 bg-transparent text-base font-semibold outline-none placeholder:font-medium placeholder:text-muted-foreground sm:text-lg"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="grid size-10 shrink-0 place-items-center rounded-full text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 md:size-8"
            >
              <XIcon className="size-4" />
            </button>
          ) : null}
          <Kbd className="hidden sm:inline-flex">Esc</Kbd>
        </div>
        <CommandPrimitive.List className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain p-2 outline-none">
          {!order.length ? (
            <div className="flex animate-fade flex-col items-center gap-1.5 px-4 pt-8 pb-4 text-center">
              <span className="grid size-11 place-items-center rounded-2xl bg-muted text-muted-foreground">
                <SearchXIcon className="size-5" />
              </span>
              <p className="mt-1 text-sm font-bold">
                No matches for “{q.length > 32 ? `${q.slice(0, 31)}…` : q}”
              </p>
            </div>
          ) : null}
          {actionDefs.length ? (
            <CommandPrimitive.Group heading="Actions" className={groupClass}>
              {actionDefs.map((a) => (
                <CommandPrimitive.Item
                  key={a.id}
                  value={`act:${a.id}`}
                  onSelect={() => runAction(a.id)}
                  className={rowClass}
                >
                  <span
                    aria-hidden="true"
                    className={cn(tileClass, "hue-primary")}
                  >
                    {actionIcon(a.id)}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-bold">
                    {a.label}
                  </span>
                  {a.id === "new-revision" ? (
                    <Shortcut keys={["⌥", "N"]} />
                  ) : null}
                  <EnterHint />
                </CommandPrimitive.Item>
              ))}
            </CommandPrimitive.Group>
          ) : null}
          {pages.length ? (
            <CommandPrimitive.Group heading="Go to" className={groupClass}>
              {pages.map((item) => (
                <CommandPrimitive.Item
                  key={item.href}
                  value={`page:${item.href}`}
                  onSelect={() => run(() => router.push(item.href))}
                  className={rowClass}
                >
                  <span
                    aria-hidden="true"
                    className={cn(tileClass, hueClass[item.hue ?? "muted"])}
                  >
                    <item.icon />
                  </span>
                  <span className="min-w-0 flex-1 truncate font-bold">
                    {item.label}
                  </span>
                  {item.href === "/app/reminders" ? (
                    <Shortcut keys={["⌥", "T"]} />
                  ) : null}
                  <EnterHint />
                </CommandPrimitive.Item>
              ))}
            </CommandPrimitive.Group>
          ) : null}
        </CommandPrimitive.List>
        <div className="hidden shrink-0 items-center gap-4 border-t px-5 py-2.5 text-xs font-medium text-muted-foreground sm:flex">
          <span className="flex items-center gap-1.5">
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd>
            Navigate
          </span>
          <span className="flex items-center gap-1.5">
            <Kbd>↵</Kbd>
            Open
          </span>
          <span className="flex items-center gap-1.5">
            <Kbd>Esc</Kbd>
            Close
          </span>
        </div>
      </CommandPrimitive>
    </CommandDialog>
  );
}

/** A keyboard shortcut beside a palette row, from `md` up. */
function Shortcut({ keys }: { keys: string[] }) {
  return (
    <span className="hidden items-center gap-0.5 group-data-selected/row:hidden md:flex">
      <Kbd>{useModKey()}</Kbd>
      {keys.map((key) => (
        <Kbd key={key}>{key}</Kbd>
      ))}
    </span>
  );
}

const onApple = () => /Mac|iPhone|iPad/.test(navigator.platform);

/** ⌘ on Apple devices, Ctrl elsewhere. */
function useModKey() {
  return useInBrowser() && onApple() ? "⌘" : "Ctrl";
}

/** The label of a ⌘ / Ctrl shortcut: "⌘K" on Apple devices, "Ctrl K" elsewhere. */
export function useShortcut(key: string) {
  return useInBrowser() && onApple() ? `⌘${key}` : `Ctrl ${key}`;
}

function useShortcutLabel() {
  return useShortcut("K");
}

/** Search field look-alike that opens the palette. `wide` shows the
 * placeholder text at every width, as the sidebar does; otherwise it is an
 * icon button on phones and grows from `sm` up. */
export function CommandMenuTrigger({
  wide = false,
  className,
}: {
  wide?: boolean;
  className?: string;
}) {
  const { setOpen } = useCommandMenu();
  const shortcut = useShortcutLabel();

  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      aria-label="Search"
      className={cn(
        "pressable flex h-10 items-center gap-2 rounded-full border bg-background text-sm font-medium text-muted-foreground transition-colors outline-none hover:border-primary/30 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 md:h-9",
        wide
          ? "w-full px-3.5"
          : "w-10 justify-center sm:w-56 sm:justify-start sm:px-3.5 md:w-64",
        className,
      )}
    >
      <SearchIcon className="size-4 shrink-0" />
      <span className={cn("flex-1 text-left", !wide && "hidden sm:block")}>
        Search…
      </span>
      <Kbd className={cn(!wide && "hidden sm:inline-flex")}>{shortcut}</Kbd>
    </button>
  );
}
