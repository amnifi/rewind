import type { LucideIcon } from "lucide-react";
import type * as React from "react";
import { cn } from "@/lib/utils";
import { type Tone, toneDot, tonePill, toneSoft, toneSolid } from "./tone";

const TILE_SIZES = {
  xs: "size-7 rounded-lg [&_svg]:size-3.5",
  sm: "size-9 rounded-xl [&_svg]:size-4",
  md: "size-11 rounded-xl [&_svg]:size-5",
  lg: "size-14 rounded-2xl [&_svg]:size-6",
} as const;

/** Rounded, coloured square holding a single icon. */
export function IconTile({
  icon: Icon,
  tone = "brand",
  variant = "soft",
  size = "sm",
  className,
}: {
  icon: LucideIcon;
  tone?: Tone;
  variant?: "soft" | "solid";
  size?: keyof typeof TILE_SIZES;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center",
        TILE_SIZES[size],
        variant === "solid" ? toneSolid[tone] : toneSoft[tone],
        className,
      )}
    >
      <Icon />
    </span>
  );
}

/** Tinted pill with an optional status dot or icon. */
export function StatusPill({
  tone = "muted",
  icon: Icon,
  dot = false,
  pulse = false,
  className,
  children,
}: {
  tone?: Tone;
  icon?: LucideIcon;
  dot?: boolean;
  pulse?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold whitespace-nowrap",
        tonePill[tone],
        className,
      )}
    >
      {dot ? (
        <span className="relative flex size-1.5">
          {pulse ? (
            <span
              className={cn(
                "absolute inline-flex size-full animate-ping rounded-full opacity-60",
                toneDot[tone],
              )}
            />
          ) : null}
          <span
            className={cn(
              "relative inline-flex size-1.5 rounded-full",
              toneDot[tone],
            )}
          />
        </span>
      ) : null}
      {Icon ? <Icon className="size-3" /> : null}
      {children}
    </span>
  );
}

/** Section title row used between blocks on a page. */
export function SectionHeader({
  title,
  description,
  action,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between",
        className,
      )}
    >
      <div className="min-w-0">
        <h2 className="text-xl font-extrabold tracking-tight text-foreground">
          {title}
        </h2>
        {description ? (
          <p className="text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {action ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {action}
        </div>
      ) : null}
    </div>
  );
}
