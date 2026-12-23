/**
 * Colour tones shared by icon tiles and status pills. Every tone carries a
 * clear, soft colour from a semantic token (brand = primary, indigo = docs,
 * violet = assistant, pink = reminders), so tiles read at a glance; `muted`
 * is the neutral one. Classes are spelled out in full so Tailwind can see
 * them at build time.
 */
export type Tone =
  | "brand"
  | "indigo"
  | "violet"
  | "pink"
  | "success"
  | "warning"
  | "info"
  | "destructive"
  | "muted";

/** Soft tinted background + coloured foreground, for icon tiles. */
export const toneSoft: Record<Tone, string> = {
  brand: "bg-secondary text-primary ring-1 ring-inset ring-primary/20",
  indigo: "bg-docs/12 text-docs ring-1 ring-inset ring-docs/20",
  violet: "bg-assistant/12 text-assistant ring-1 ring-inset ring-assistant/20",
  pink: "bg-reminders/12 text-reminders ring-1 ring-inset ring-reminders/20",
  success: "bg-success/12 text-success ring-1 ring-inset ring-success/20",
  warning: "bg-warning/14 text-warning ring-1 ring-inset ring-warning/25",
  info: "bg-info/12 text-info ring-1 ring-inset ring-info/20",
  destructive:
    "bg-destructive/12 text-destructive ring-1 ring-inset ring-destructive/20",
  muted: "bg-muted text-muted-foreground ring-1 ring-inset ring-border",
};

/** Flat solid fill, for feature tiles. */
export const toneSolid: Record<Tone, string> = {
  brand: "bg-primary text-primary-foreground",
  indigo: "bg-docs text-background",
  violet: "bg-assistant text-background",
  pink: "bg-reminders text-background",
  success: "bg-success text-background",
  warning: "bg-warning text-background",
  info: "bg-info text-background",
  destructive: "bg-destructive text-background",
  muted: "bg-muted text-foreground ring-1 ring-inset ring-border",
};

/** Pill styling: tinted fill, border and text. */
export const tonePill: Record<Tone, string> = {
  brand: "border-primary/25 bg-primary/10 text-primary",
  indigo: "border-docs/25 bg-docs/10 text-docs",
  violet: "border-assistant/25 bg-assistant/10 text-assistant",
  pink: "border-reminders/25 bg-reminders/10 text-reminders",
  success: "border-success/25 bg-success/10 text-success",
  warning: "border-warning/30 bg-warning/12 text-warning",
  info: "border-info/25 bg-info/10 text-info",
  destructive: "border-destructive/25 bg-destructive/10 text-destructive",
  muted: "border-border bg-muted text-muted-foreground",
};

/** Dot colour for status indicators. */
export const toneDot: Record<Tone, string> = {
  brand: "bg-primary",
  indigo: "bg-brand-1",
  violet: "bg-brand-2",
  pink: "bg-brand-3",
  success: "bg-success",
  warning: "bg-warning",
  info: "bg-info",
  destructive: "bg-destructive",
  muted: "bg-muted-foreground",
};
