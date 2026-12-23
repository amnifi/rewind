import {
  BugIcon,
  CheckIcon,
  CircleCheckIcon,
  CircleHelpIcon,
  ClipboardListIcon,
  FlameIcon,
  InfoIcon,
  ListIcon,
  type LucideIcon,
  PencilIcon,
  QuoteIcon,
  TriangleAlertIcon,
  XIcon,
  ZapIcon,
} from "lucide-react";

/** Colour family; each maps to a theme token in globals.css. */
export type CalloutTone =
  "info" | "tip" | "success" | "warning" | "danger" | "example" | "quote";

/** Obsidian's built-in callout types, with the aliases each one answers to. */
export const calloutTypes: {
  type: string;
  label: string;
  aliases: string[];
  icon: LucideIcon;
  tone: CalloutTone;
}[] = [
  { type: "note", label: "Note", aliases: [], icon: PencilIcon, tone: "info" },
  {
    type: "abstract",
    label: "Abstract",
    aliases: ["summary", "tldr"],
    icon: ClipboardListIcon,
    tone: "tip",
  },
  { type: "info", label: "Info", aliases: [], icon: InfoIcon, tone: "info" },
  {
    type: "todo",
    label: "Todo",
    aliases: [],
    icon: CircleCheckIcon,
    tone: "info",
  },
  {
    type: "tip",
    label: "Tip",
    aliases: ["hint", "important"],
    icon: FlameIcon,
    tone: "tip",
  },
  {
    type: "success",
    label: "Success",
    aliases: ["check", "done"],
    icon: CheckIcon,
    tone: "success",
  },
  {
    type: "question",
    label: "Question",
    aliases: ["help", "faq"],
    icon: CircleHelpIcon,
    tone: "warning",
  },
  {
    type: "warning",
    label: "Warning",
    aliases: ["caution", "attention"],
    icon: TriangleAlertIcon,
    tone: "warning",
  },
  {
    type: "failure",
    label: "Failure",
    aliases: ["fail", "missing"],
    icon: XIcon,
    tone: "danger",
  },
  {
    type: "danger",
    label: "Danger",
    aliases: ["error"],
    icon: ZapIcon,
    tone: "danger",
  },
  { type: "bug", label: "Bug", aliases: [], icon: BugIcon, tone: "danger" },
  {
    type: "example",
    label: "Example",
    aliases: [],
    icon: ListIcon,
    tone: "example",
  },
  {
    type: "quote",
    label: "Quote",
    aliases: ["cite"],
    icon: QuoteIcon,
    tone: "quote",
  },
];

/** Looks up a type or alias; unknown types look like a note, as in Obsidian. */
export function calloutStyle(type: string) {
  const key = type.toLowerCase();
  const found =
    calloutTypes.find(
      (entry) => entry.type === key || entry.aliases.includes(key),
    ) ?? calloutTypes[0];
  // The default title is the type as written, e.g. "[!faq]" reads "Faq".
  const label = key ? key[0].toUpperCase() + key.slice(1) : found.label;
  return { ...found, label };
}
