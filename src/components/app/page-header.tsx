import type { LucideIcon } from "lucide-react";
import { hueClass, type NavHue } from "@/components/app/nav-config";
import { cn } from "@/lib/utils";

/** Title block that opens every app page: eyebrow, h1, lede, right-side
 * actions. With `icon`, the section's icon sits beside the title in its hue
 * tile, matching the sidebar row and the phone header. */
export function PageHeader({
  eyebrow,
  icon: Icon,
  hue = "primary",
  title,
  description,
  actions,
  className,
}: {
  eyebrow?: React.ReactNode;
  icon?: LucideIcon;
  hue?: NavHue;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "flex animate-rise flex-col gap-4 sm:flex-row sm:items-end sm:justify-between",
        hueClass[hue],
        className,
      )}
    >
      <div className="min-w-0 space-y-1.5">
        {eyebrow}
        <h1 className="flex items-center gap-3.5 text-[1.75rem]/tight font-extrabold tracking-tight sm:text-[2.5rem]/tight">
          {Icon ? (
            <span
              aria-hidden="true"
              className="hidden size-12 shrink-0 -rotate-3 place-items-center rounded-2xl bg-hue-soft text-hue ring-1 ring-hue ring-inset transition-transform duration-(--motion-base) ease-spring hover:rotate-0 md:grid [&_svg]:size-6 [&_svg]:fill-hue-soft"
            >
              <Icon />
            </span>
          ) : null}
          <span className="min-w-0">{title}</span>
        </h1>
        {description ? (
          <p className="max-w-xl text-[0.9375rem]/relaxed text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {actions}
        </div>
      ) : null}
    </header>
  );
}
