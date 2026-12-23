"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { cycleItems } from "@/components/app/nav-config";
import { cn } from "@/lib/utils";
import { cycleHref } from "./cycle-format";

type CyclePath =
  | "/app/cycle"
  | "/app/cycle/calendar"
  | "/app/cycle/history"
  | "/app/cycle/insights";

/** Home reads "Today" here, like the iOS app's first tab. */
const TAB_LABELS: Record<string, string> = { "/app/cycle": "Today" };

function CycleNavLinks({ ownerId }: { ownerId: string | null }) {
  const pathname = usePathname();
  const activeHref = cycleItems.find((item) => item.match(pathname))?.href;

  return (
    <nav
      aria-label="Cycle views"
      className="grid grid-cols-4 rounded-full bg-muted p-1 md:w-fit md:min-w-md"
    >
      {cycleItems.map((item) => {
        const active = item.href === activeHref;
        const href = cycleHref(item.href as CyclePath, { ownerId });
        return (
          <Link
            key={item.href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative flex h-10 min-w-0 items-center justify-center rounded-full px-2 text-[0.8125rem] whitespace-nowrap outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/40 md:h-8 md:px-4",
              active
                ? "font-bold text-foreground"
                : "font-semibold text-muted-foreground hover:text-foreground",
            )}
          >
            {active ? (
              <motion.span
                layoutId="cycle-tab"
                aria-hidden="true"
                transition={{ type: "spring", duration: 0.3, bounce: 0.15 }}
                className="absolute inset-0 z-0 rounded-full bg-background shadow-[0_1px_4px_rgb(0_0_0/0.12)] dark:bg-foreground/14 dark:shadow-none"
              />
            ) : null}
            <span className="relative truncate">
              {TAB_LABELS[item.href] ?? item.label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

/**
 * The Cycle section's views (Today, Calendar, History, Insights) as an iOS
 * segmented control: a muted track with a sliding thumb.
 * Keeps `?owner=` when viewing someone else's cycle (and falls back to the
 * default shared owner when the viewer doesn't track their own), dropping it
 * for the user's own cycle.
 */
export function CycleNav({
  currentUserId,
  ownTracking = true,
  defaultOwnerId = null,
}: {
  currentUserId?: string;
  ownTracking?: boolean;
  defaultOwnerId?: string | null;
}) {
  const searchParams = useSearchParams();
  const rawOwner = searchParams.get("owner")?.trim() || null;
  const ownerId =
    rawOwner && rawOwner !== currentUserId
      ? rawOwner
      : ownTracking
        ? null
        : defaultOwnerId;
  return <CycleNavLinks ownerId={ownerId} />;
}

/** Static shell fallback for `<Suspense>` around `CycleNav`. */
export function CycleNavFallback() {
  return <CycleNavLinks ownerId={null} />;
}
