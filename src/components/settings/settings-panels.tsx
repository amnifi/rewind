"use client";

import {
  CalendarIcon,
  ChevronRightIcon,
  ClockIcon,
  type LucideIcon,
  MonitorIcon,
  MoonIcon,
  PaletteIcon,
  SunIcon,
} from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { InlineError } from "@/components/app/inline-error";
import { IconTile } from "@/components/brand/primitives";
import type { Tone } from "@/components/brand/tone";
import { useTheme } from "@/components/theme-toggle";
import { useDateFormatPreference } from "@/components/use-date-format";
import type { DateOrder, TimeFormatPreference } from "@/lib/date-format";
import type { ThemePreference } from "@/lib/theme";
import { cn } from "@/lib/utils";

/** An inset grouped card on the grouped fill, like iOS Settings: no border,
 * no shadow; rows inside have no fill of their own. */
export const settingsCardClass = "rounded-3xl bg-muted";

/** Rows in an inset grouped list, divided by hairlines. Use on a `ul`. */
export const settingsListClass =
  "flex flex-col divide-y divide-foreground/7 overflow-hidden rounded-3xl bg-muted";

/** A form laid out inside a grouped card; inputs stay white. */
export const settingsFormClass = `${settingsCardClass} p-4 sm:p-5`;

/** A quiet notice (`Alert`) on a settings page: the grouped fill, no border. */
export const settingsNoticeClass = "rounded-2xl border-0 bg-muted px-4 py-3";

/** Interactive row inside a grouped list: hover and press feedback, focus ring. */
export const settingsRowActionClass =
  "outline-none transition-colors hover:bg-foreground/4 active:bg-foreground/7 focus-visible:bg-foreground/4 focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:ring-inset";

/**
 * The large title that opens every Settings and Admin page, like iOS:
 * an optional eyebrow, the title, a muted line under it and round actions.
 */
export function SettingsTitle({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <header className="flex animate-rise flex-wrap items-end justify-between gap-3">
      <div className="min-w-0 flex-1">
        {eyebrow ? <div className="mb-1.5 flex">{eyebrow}</div> : null}
        <h1 className="text-[2.125rem]/tight font-extrabold tracking-tight wrap-anywhere sm:text-[2.5rem]/tight">
          {title}
        </h1>
        {description ? (
          <p className="mt-1 max-w-xl text-[0.9375rem] font-medium text-muted-foreground">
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

/**
 * One group on a settings page, like iOS Settings: a small uppercase label
 * above the grouped card(s) and a muted footnote under them. `danger` turns
 * the label red for delete/leave groups.
 */
export function SettingsSection({
  title,
  description,
  action,
  danger = false,
  className,
  children,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  danger?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("flex min-w-0 flex-col gap-2", className)}>
      <div className="flex min-h-6 flex-wrap items-end justify-between gap-x-3 gap-y-2 px-4">
        <h2
          className={cn(
            "text-[0.8125rem] font-semibold tracking-wide uppercase",
            danger ? "text-destructive" : "text-muted-foreground",
          )}
        >
          {title}
        </h2>
        {action ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {action}
          </div>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-col gap-3">{children}</div>
      {description ? (
        <p className="px-4 text-[0.8125rem]/snug text-muted-foreground">
          {description}
        </p>
      ) : null}
    </section>
  );
}

/** A row's leading icon: a small tinted square, like iOS Settings. */
export function SettingsRowIcon({
  icon,
  tone = "brand",
  className,
}: {
  icon: LucideIcon;
  tone?: Tone;
  className?: string;
}) {
  return (
    <IconTile
      icon={icon}
      tone={tone}
      size="xs"
      className={cn(
        "size-7.5 rounded-[0.625rem] [&_svg]:size-4 [&_svg]:stroke-[2.25]",
        className,
      )}
    />
  );
}

/**
 * Destructive actions (delete account, leave or delete an organization):
 * its own grouped card with a red icon, the title in red, the copy under it
 * and the buttons beside it from `sm` up.
 */
export function DangerZone({
  icon,
  title,
  description,
  children,
}: {
  icon: LucideIcon;
  title: React.ReactNode;
  description: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-3xl bg-muted px-4 py-3.5 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <SettingsRowIcon icon={icon} tone="destructive" />
        <div className="min-w-0 flex-1">
          <p className="text-[0.9375rem] font-semibold text-destructive">
            {title}
          </p>
          <p className="text-[0.8125rem]/snug text-muted-foreground">
            {description}
          </p>
        </div>
      </div>
      <div className="flex flex-col gap-2 sm:shrink-0 sm:flex-row">
        {children}
      </div>
    </div>
  );
}

/** Inset grouped list of settings rows, divided by hairlines. */
export function SettingsCard({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex flex-col divide-y divide-foreground/7 overflow-hidden rounded-3xl bg-muted",
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * One setting, about 52px tall: a tinted icon, the title and a muted line,
 * and its control (a switch, a button, a value) on the right. Controls wrap
 * under the text only when the row is too narrow. `below` spans the width
 * under the text.
 */
export function SettingsRow({
  icon,
  tone = "brand",
  title,
  description,
  children,
  below,
  error,
}: {
  icon: LucideIcon;
  /** Icon tile colour; brand violet unless the row has its own hue. */
  tone?: Tone;
  title: string;
  description?: React.ReactNode;
  children?: React.ReactNode;
  below?: React.ReactNode;
  /** Why the row's last change failed. */
  error?: string | null;
}) {
  return (
    <div className="flex min-h-13 flex-col justify-center gap-3 px-4 py-3">
      <div className="flex items-center gap-3">
        <SettingsRowIcon icon={icon} tone={tone} />
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2">
          <div className="min-w-[min(100%,11rem)] flex-1">
            <p className="text-[0.9375rem] font-semibold text-foreground">
              {title}
            </p>
            {description ? (
              <p className="text-[0.8125rem]/snug text-muted-foreground">
                {description}
              </p>
            ) : null}
            <InlineError message={error} className="mt-1" />
          </div>
          {children ? (
            <div className="ms-auto flex shrink-0 items-center gap-2">
              {children}
            </div>
          ) : null}
        </div>
      </div>
      {below}
    </div>
  );
}

/**
 * A grouped-list row that goes somewhere: icon, label, an optional value and
 * a chevron, like a navigation row in iOS Settings.
 */
export function SettingsLinkRow({
  href,
  icon,
  tone = "brand",
  label,
  value,
  current = false,
}: {
  href: string;
  icon: LucideIcon;
  tone?: Tone;
  label: React.ReactNode;
  value?: React.ReactNode;
  current?: boolean;
}) {
  return (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      className={cn(
        "flex min-h-13 items-center gap-3 px-4 py-2.5",
        settingsRowActionClass,
      )}
    >
      <SettingsRowIcon icon={icon} tone={tone} />
      <span className="min-w-0 flex-1 truncate text-[0.9375rem] font-semibold">
        {label}
      </span>
      {value ? (
        <span className="max-w-[45%] shrink-0 truncate text-[0.9375rem] text-muted-foreground">
          {value}
        </span>
      ) : null}
      <ChevronRightIcon
        aria-hidden="true"
        className="size-4.5 shrink-0 text-muted-foreground/70"
      />
    </Link>
  );
}

/**
 * A grouped-list row that does something: the whole row is the button.
 * `destructive` sets it in red, like "Delete account" in iOS Settings.
 */
export function SettingsActionRow({
  icon,
  label,
  destructive = false,
  disabled,
  onClick,
  children,
}: {
  icon?: LucideIcon;
  label: React.ReactNode;
  destructive?: boolean;
  disabled?: boolean;
  onClick: () => void;
  /** Trailing content, e.g. a spinner. */
  children?: React.ReactNode;
}) {
  const Icon = icon;
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex min-h-13 w-full items-center gap-3 px-4 py-2.5 text-left text-[0.9375rem] font-semibold disabled:pointer-events-none disabled:opacity-50",
        settingsRowActionClass,
        destructive ? "text-destructive" : "text-primary",
      )}
    >
      {Icon ? (
        <SettingsRowIcon
          icon={Icon}
          tone={destructive ? "destructive" : "brand"}
        />
      ) : null}
      <span className="min-w-0 flex-1">{label}</span>
      {children}
    </button>
  );
}

const themeOptions: {
  value: ThemePreference;
  label: string;
  icon: LucideIcon;
}[] = [
  { value: "light", label: "Light", icon: SunIcon },
  { value: "dark", label: "Dark", icon: MoonIcon },
  { value: "system", label: "System", icon: MonitorIcon },
];

/** An iOS-style segmented control for one choice, under a settings row:
 * a soft track with a white thumb that slides to the pick. */
function OptionGroup<T extends string>({
  legend,
  options,
  value,
  onChange,
}: {
  legend: string;
  options: { value: T; label: string; icon?: LucideIcon }[];
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <fieldset
      className={cn(
        "grid gap-0.5 rounded-xl bg-foreground/6 p-0.5 sm:ml-10.5",
        options.length === 3 ? "grid-cols-3" : "grid-cols-2",
      )}
    >
      <legend className="sr-only">{legend}</legend>
      {options.map((option) => {
        const selected = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              "relative flex h-10 min-w-0 items-center justify-center gap-1.5 rounded-[0.625rem] px-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/40 sm:h-9 [&_svg]:shrink-0",
              selected
                ? "font-semibold text-foreground"
                : "font-medium text-muted-foreground hover:text-foreground",
            )}
          >
            {selected ? (
              <motion.span
                layoutId={`option-${legend}`}
                aria-hidden="true"
                transition={{ type: "spring", duration: 0.3, bounce: 0.15 }}
                className="absolute inset-0 rounded-[0.625rem] bg-background shadow-soft"
              />
            ) : null}
            {option.icon ? (
              <option.icon className="relative size-4" aria-hidden="true" />
            ) : null}
            <span className="relative truncate">{option.label}</span>
          </button>
        );
      })}
    </fieldset>
  );
}

const timeOptions: { value: TimeFormatPreference; label: string }[] = [
  { value: "12h", label: "12-hour" },
  { value: "24h", label: "24-hour" },
  { value: "system", label: "System" },
];

const orderOptions: { value: DateOrder; label: string }[] = [
  { value: "day", label: "12 Nov" },
  { value: "month", label: "Nov 12" },
];

export function AppearanceSettings() {
  const { preference, setTheme } = useTheme();
  const dates = useDateFormatPreference();

  return (
    <SettingsCard>
      <SettingsRow
        icon={PaletteIcon}
        tone="violet"
        title="Theme"
        description="Pick a look, or follow your device's setting."
        below={
          <OptionGroup
            legend="Theme"
            options={themeOptions}
            value={preference}
            onChange={setTheme}
          />
        }
      />
      <SettingsRow
        icon={ClockIcon}
        tone="info"
        title="Time format"
        description="5:30 pm or 17:30, for revisions and every time shown."
        below={
          <OptionGroup
            legend="Time format"
            options={timeOptions}
            value={dates.time}
            onChange={dates.setTime}
          />
        }
      />
      <SettingsRow
        icon={CalendarIcon}
        tone="indigo"
        title="Date format"
        description="Day first or month first."
        below={
          <OptionGroup
            legend="Date format"
            options={orderOptions}
            value={dates.order}
            onChange={dates.setOrder}
          />
        }
      />
    </SettingsCard>
  );
}
