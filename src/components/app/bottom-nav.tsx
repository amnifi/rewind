"use client";

import { PlusIcon } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { CreateSheet } from "@/components/app/create-sheet";
import {
  bottomNavItems,
  cycleItem,
  hueClass,
  type NavItem,
} from "@/components/app/nav-config";
import { useCycleVisible } from "@/components/app/nav-visibility";
import { useAssistantAttention } from "@/components/assistant/assistant-panel";
import { useAssistant } from "@/components/assistant/assistant-provider";
import { cn } from "@/lib/utils";

const tabClass =
  "pressable group/tab relative flex h-full min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[0.6875rem] outline-none focus-visible:ring-3 focus-visible:ring-ring/40";

/**
 * Phone tab bar, floating like iOS: a glass capsule with Home (the
 * revisions list), the Assistant (opened as a drawer over the page) and
 * Cycle when the account has it, and the round Create button beside it.
 * Settings and Admin live in the account menu in the top bar. The current
 * tab's pill slides across and its icon fills in its section colour.
 */
export function BottomNav({
  badges = {},
}: {
  /** Count badges streamed in by the layout, by tab href. */
  badges?: Partial<Record<string, React.ReactNode>>;
}) {
  const pathname = usePathname();
  const [creating, setCreating] = useState(false);
  const cycleVisible = useCycleVisible();

  return (
    <>
      <nav
        data-slot="bottom-nav"
        aria-label="Main"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-40 pr-[max(--spacing(4),env(safe-area-inset-right))] pb-[max(--spacing(3),env(safe-area-inset-bottom))] pl-[max(--spacing(4),env(safe-area-inset-left))] md:hidden"
      >
        <div className="mx-auto flex max-w-md items-center gap-2.5">
          <div className="bar-glass pointer-events-auto flex h-15.5 min-w-0 flex-1 items-center rounded-full p-1 shadow-float ring-1 ring-foreground/6">
            {bottomNavItems.left.map((item) => (
              <Tab
                key={item.href}
                item={item}
                active={item.match(pathname)}
                badge={badges[item.href]}
              />
            ))}
            {bottomNavItems.right.map((item) => (
              <AssistantTab key={item.href} item={item} />
            ))}
            {cycleVisible ? (
              <Tab item={cycleItem} active={cycleItem.match(pathname)} />
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => setCreating(true)}
            aria-label="New revision"
            aria-haspopup="dialog"
            className="pressable pointer-events-auto grid size-15.5 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground shadow-glow outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&_svg]:size-6.5"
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
        </div>
      </nav>
      <CreateSheet open={creating} onOpenChange={setCreating} />
    </>
  );
}

function Tab({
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
        tabClass,
        hueClass[item.hue ?? "primary"],
        active
          ? "font-bold text-foreground"
          : "font-semibold text-foreground/80",
      )}
    >
      <TabIcon icon={item.icon} active={active} badge={badge} />
      <span
        className={cn("relative max-w-full truncate", active && "text-hue")}
      >
        {item.shortLabel ?? item.label}
      </span>
    </Link>
  );
}

/** Opens the assistant drawer over the current page rather than leaving it.
 * On the assistant page itself the chat is already there. */
function AssistantTab({ item }: { item: NavItem }) {
  const { open, setOpen, onPage } = useAssistant();
  const { busy, waiting } = useAssistantAttention();
  const active = open || onPage;
  // Shows when a reply is coming or something awaits you.
  const attention =
    !open && (busy || waiting > 0)
      ? waiting > 0
        ? "bg-warning"
        : "bg-success"
      : null;
  return (
    <button
      type="button"
      onClick={() => {
        if (!onPage) setOpen(true);
      }}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-current={onPage ? "page" : undefined}
      className={cn(
        tabClass,
        hueClass[item.hue ?? "primary"],
        active
          ? "font-bold text-foreground"
          : "font-semibold text-foreground/80",
      )}
    >
      <TabIcon icon={item.icon} active={active} />
      {attention ? (
        <span
          aria-hidden="true"
          className={cn(
            "absolute top-2.5 ml-6 size-2.5 animate-pop rounded-full ring-2 ring-background",
            attention,
          )}
        />
      ) : null}
      <span
        className={cn("relative max-w-full truncate", active && "text-hue")}
      >
        {item.shortLabel ?? item.label}
      </span>
    </button>
  );
}

function TabIcon({
  icon: Icon,
  active,
  badge,
}: {
  icon: NavItem["icon"];
  active: boolean;
  badge?: React.ReactNode;
}) {
  return (
    <>
      {active ? (
        <motion.span
          layoutId="tab-active"
          aria-hidden="true"
          className="absolute inset-0 rounded-full bg-hue-soft"
        />
      ) : null}
      <span
        className={cn(
          "relative grid size-6 place-items-center [&_svg]:size-5.5",
          active ? "text-hue" : "group-active/tab:scale-90",
        )}
      >
        <Icon
          aria-hidden="true"
          strokeWidth={active ? 2.25 : 2}
          className={cn(active && "fill-hue-soft")}
        />
        {badge}
      </span>
    </>
  );
}
