import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import type * as React from "react";
import { Illustration } from "@/components/brand/illustrations";
import { StatusPill } from "@/components/brand/primitives";
import type { Tone } from "@/components/brand/tone";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";

/** Full-width action buttons on phones, inline from `sm:` up. */
export const errorActionClass = "h-10 w-full px-4 sm:h-9 sm:w-auto";

/** Server errors carry a hash matching the server log entry. */
export function errorDigest(error: unknown) {
  return error instanceof Error && "digest" in error
    ? String(error.digest)
    : undefined;
}

/** Illustration, status code, message and actions for 404 and error
 * boundaries: a compass for "not found", a broken cloud for the rest. */
export function ErrorState({
  icon,
  tone = "brand",
  code,
  title,
  description,
  digest,
  actions,
  className,
}: {
  icon: LucideIcon;
  tone?: Tone;
  code: string;
  title: React.ReactNode;
  description: React.ReactNode;
  /** Server error hash, shown so a report can be matched to the logs. */
  digest?: string;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "mx-auto flex w-full max-w-md flex-col items-center gap-7 text-center",
        className,
      )}
    >
      <Illustration
        kind={code === "404" ? "lost" : "error"}
        className="h-36 animate-pop sm:h-44"
      />
      <div className="flex animate-rise flex-col items-center gap-3">
        <StatusPill tone={tone} icon={icon}>
          <span translate="no">{code}</span>
        </StatusPill>
        <h1 className="text-[1.75rem]/tight font-black tracking-tight text-balance text-foreground sm:text-[2.5rem]/[1.1]">
          {title}
        </h1>
        <p className="max-w-sm text-[0.9375rem]/relaxed text-balance text-muted-foreground">
          {description}
        </p>
        {digest ? (
          <p className="mt-1 rounded-full border px-3 py-1 text-xs break-all text-muted-foreground">
            Reference:{" "}
            <span translate="no" className="font-bold text-foreground">
              {digest}
            </span>
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex w-full animate-rise flex-col gap-2 [animation-delay:80ms] sm:w-auto sm:flex-row sm:justify-center">
          {actions}
        </div>
      ) : null}
    </div>
  );
}

/** Standalone page chrome for errors outside the app shell. */
export function ErrorScreen({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-1 flex-col bg-background">
      <header className="flex items-center justify-between px-4 pt-[max(--spacing(4),env(safe-area-inset-top))] sm:px-6 sm:pt-6 lg:px-8">
        <Link
          href="/"
          aria-label="Rewind home"
          className="rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
        >
          <Logo />
        </Link>
        <ThemeToggle />
      </header>

      <main className="flex flex-1 items-center px-4 py-12 pb-[max(--spacing(12),env(safe-area-inset-bottom))] sm:px-6 lg:px-8">
        {children}
      </main>
    </div>
  );
}
