"use client";

import { getToolName, type UIMessage } from "ai";
import {
  ArchiveRestoreIcon,
  ArrowUpRightIcon,
  BellIcon,
  CheckIcon,
  ChevronRightIcon,
  CircleAlertIcon,
  CloudUploadIcon,
  DropletIcon,
  GlobeIcon,
  type LucideIcon,
  TagIcon,
  Trash2Icon,
  UsersRoundIcon,
  WrenchIcon,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { IconTile, StatusPill } from "@/components/brand/primitives";
import { type Tone, toneSoft } from "@/components/brand/tone";
import { Button } from "@/components/ui/button";
import {
  CodeBlock,
  CodeBlockContent,
  CodeBlockHeader,
  CodeBlockTitle,
} from "@/components/ui/code-block";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import { useAssistant } from "./assistant-provider";

export type ToolPart = Extract<
  UIMessage["parts"][number],
  { toolCallId: string }
>;

function field(value: unknown, name: string): string | null {
  if (!value || typeof value !== "object") return null;
  const found = (value as Record<string, unknown>)[name];
  return typeof found === "string" ? found : null;
}

const quoted = (title: string | null) => (title ? `"${title}"` : "it");

function records(value: unknown, name: string): Record<string, unknown>[] {
  if (!value || typeof value !== "object") return [];
  const found = (value as Record<string, unknown>)[name];
  return Array.isArray(found)
    ? found.filter((item) => item && typeof item === "object")
    : [];
}

/** What a bulk call worked on; older chats saved one `title` instead. */
function itemsOf(output: unknown) {
  const items = records(output, "items");
  if (items.length) return items;
  return field(output, "title") ? [output as Record<string, unknown>] : [];
}

/** Titles a call is about, from its result once done, else its input. */
function titlesOf(input: unknown, output: unknown): string[] {
  const done = itemsOf(output).map((item) => field(item, "title") ?? "");
  if (done.length) return done;
  const titles =
    input && typeof input === "object" && "titles" in input
      ? (input as { titles: unknown }).titles
      : null;
  if (Array.isArray(titles)) {
    return titles.filter((t): t is string => typeof t === "string");
  }
  for (const list of ["reminders"]) {
    const asked = records(input, list).map((item) => field(item, "title"));
    if (asked.length) return asked.map((t) => t ?? "");
  }
  const one = field(input, "title");
  return one ? [one] : [];
}

/** `"Roadmap"` for one item, `3 revisions` for several. */
function them(titles: string[], noun: string, prefix = false) {
  if (titles.length > 1) {
    return `${titles.length} ${noun.endsWith("y") ? `${noun.slice(0, -1)}ies` : `${noun}s`}`;
  }
  const one = quoted(titles[0] || null);
  return prefix ? `${noun} ${one}` : one;
}

/** A few of a batch's titles, for a confirmation. */
function listed(titles: string[]) {
  const shown = titles.slice(0, 3).map((t) => quoted(t || null));
  const more = titles.length - shown.length;
  return more > 0 ? `${shown.join(", ")} and ${more} more` : shown.join(", ");
}

/** Calls waiting for the user's OK in the last reply. */
export function pendingApprovals(messages: UIMessage[]) {
  const last = messages[messages.length - 1];
  if (last?.role !== "assistant") return [];
  return last.parts.filter(
    (part): part is ToolPart =>
      "toolCallId" in part &&
      part.state === "approval-requested" &&
      !part.approval.isAutomatic,
  );
}

/** One line per tool call, e.g. `Read "Roadmap"`. */
function toolLabel(part: ToolPart, done: boolean): string {
  const name = getToolName(part);
  const output = "output" in part ? part.output : undefined;
  const input = "input" in part ? part.input : undefined;
  const titles = titlesOf(input, output);
  switch (name) {
    case "create_reminder": {
      const items = itemsOf(output);
      const due = items.length === 1 ? field(items[0], "due") : null;
      return done
        ? `Added ${them(titles, "revision", true)}${due ? ` for ${due}` : ""}`
        : "Adding revisions";
    }
    case "list_reminders":
      return done ? "Checked your revisions" : "Checking your revisions";
    case "reminder_schedule":
      return done ? "Checked the schedule" : "Checking the schedule";
    case "reminder_calendar":
      return done ? "Checked the calendar" : "Checking the calendar";
    case "update_reminder": {
      const items = itemsOf(output);
      const due = items.length ? field(items[0], "due") : null;
      return done
        ? `Updated ${them(titles, "revision", true)}${due ? ` to ${due}` : ""}`
        : "Updating revisions";
    }
    case "complete_reminder": {
      const reopened =
        input && typeof input === "object" && "done" in input
          ? input.done === false
          : false;
      if (!done) return "Checking off revisions";
      return `${reopened ? "Reopened" : "Completed"} ${them(titles, "revision")}`;
    }
    case "delete_reminder":
      return done
        ? `Deleted ${them(titles, "revision", true)}`
        : "Deleting revisions";
    case "list_categories":
      return done ? "Checked your categories" : "Checking your categories";
    case "list_category_items":
    case "item_categories":
      return done ? "Looked up categories" : "Looking up categories";
    case "categorize_items":
      return done
        ? `Updated categories on ${them(titles, "item")}`
        : "Updating categories";
    case "create_categories":
      return done
        ? `Added ${them(titles, "category", true)}`
        : "Adding categories";
    case "update_categories":
      return done
        ? `Updated ${them(titles, "category", true)}`
        : "Updating categories";
    case "delete_categories":
      return done
        ? `Deleted ${them(titles, "category", true)}`
        : "Deleting categories";
    case "backup_status":
      return done ? "Checked your backups" : "Checking your backups";
    case "backup_now":
      return done ? "Started a backup to Google Drive" : "Starting a backup";
    case "restore_backup":
      return done ? "Started restoring a backup" : "Restoring a backup";
    case "delete_backups":
      return done
        ? `Deleted ${them(titles, "backup", true)}`
        : "Deleting backups";
    case "get_cycle_overview":
      return done ? "Checked your cycle" : "Checking your cycle";
    case "get_cycle_calendar":
      return done
        ? "Checked your cycle calendar"
        : "Checking your cycle calendar";
    case "get_cycle_insights":
      return done ? "Checked cycle insights" : "Checking cycle insights";
    case "list_periods":
      return done ? "Checked your periods" : "Checking your periods";
    case "log_period":
      return done ? `Logged ${them(titles, "period")}` : "Logging a period";
    case "edit_period":
      return done ? `Updated ${them(titles, "period")}` : "Updating a period";
    case "end_period":
      return done ? `Ended ${them(titles, "period")}` : "Ending a period";
    case "delete_periods":
      return done ? `Deleted ${them(titles, "period")}` : "Deleting periods";
    case "get_day_logs":
      return done ? "Checked your day logs" : "Checking your day logs";
    case "log_day":
      return done ? "Updated your day log" : "Updating your day log";
    case "update_cycle_settings":
      return done
        ? "Updated your cycle settings"
        : "Updating your cycle settings";
    case "list_cycle_shares":
      return done ? "Checked cycle sharing" : "Checking cycle sharing";
    case "stop_cycle_shares":
      return done ? `Ended ${them(titles, "share")}` : "Ending cycle sharing";
    case "web_search": {
      const query = field(input, "query");
      return `${done ? "Searched the web" : "Searching the web"} for ${query ? `"${query}"` : "results"}`;
    }
    case "read_page": {
      const url = field(output, "url") ?? field(input, "url");
      let host = "a page";
      try {
        if (url) host = new URL(url).hostname.replace(/^www\./, "");
      } catch {}
      return done ? `Read ${host}` : `Reading ${host}`;
    }
    default:
      // A tool this list doesn't know: no raw identifier in the interface.
      return done ? "Ran a tool" : "Running a tool";
  }
}

function toolIcon(name: string): LucideIcon {
  if (
    name === "delete_reminder" ||
    name === "delete_categories" ||
    name === "delete_backups" ||
    name === "delete_periods"
  ) {
    return Trash2Icon;
  }
  if (name === "list_cycle_shares" || name === "stop_cycle_shares") {
    return UsersRoundIcon;
  }
  if (
    name.includes("period") ||
    name.includes("cycle") ||
    name.includes("day_log") ||
    name === "log_day"
  ) {
    return DropletIcon;
  }
  if (name.includes("categor")) return TagIcon;
  if (name.startsWith("backup_")) return CloudUploadIcon;
  if (name === "restore_backup") return ArchiveRestoreIcon;
  if (name.endsWith("_reminder") || name.endsWith("_reminders")) {
    return BellIcon;
  }
  if (name === "web_search" || name === "read_page") return GlobeIcon;
  return WrenchIcon;
}

type Line = {
  title: string;
  status?: "running" | "error" | "pending";
  /** What the icon's colour says: done, kept, stopped and so on. */
  tone: "running" | "done" | "error" | "stopped" | "kept";
  /** A short note after the title, e.g. "Stopped". */
  note?: string;
  error?: string;
  /** Items in a batch that didn't work, by id. */
  failures?: { id: string; error: string }[];
  /** An app page the call made or found. */
  href?: string;
};

/** What an approved call is doing while it runs. */
function runningTitle(name: string, titles: string[]) {
  if (name === "delete_reminder") {
    return `Deleting ${them(titles, "revision", true)}`;
  }
  if (name === "delete_categories") {
    return `Deleting ${them(titles, "category", true)}`;
  }
  if (name === "delete_backups") {
    return `Deleting ${them(titles, "backup", true)}`;
  }
  if (name === "delete_periods") {
    return `Deleting ${them(titles, "period", true)}`;
  }
  if (name === "stop_cycle_shares") {
    return `Ending ${them(titles, "cycle share")}`;
  }
  return "Restoring a backup";
}

/** A call that asked for an OK, once answered: running, or kept. */
function confirmLine(part: ToolPart): Line | null {
  const titles = titlesOf("input" in part ? part.input : undefined, null);
  const kept = `Kept ${titles.length > 1 ? `${titles.length} items` : quoted(titles[0] || null)}`;
  if (part.state === "approval-responded") {
    return part.approval.approved
      ? {
          title: runningTitle(getToolName(part), titles),
          status: "running",
          tone: "running",
        }
      : { title: kept, tone: "kept" };
  }
  if (part.state === "output-denied") {
    return { title: kept, tone: "kept" };
  }
  return null;
}

function toLine(part: ToolPart, settled: boolean): Line {
  const line = confirmLine(part);
  if (line) return line;
  const done = part.state === "output-available";
  const output = done ? part.output : undefined;
  const error =
    part.state === "output-error" ? part.errorText : field(output, "error");
  // App pages only: read_page's url is a web page, listed under Sources.
  // A batch links its page only when it touched one.
  const items = done ? itemsOf(output) : [];
  const found =
    done && !error
      ? (field(output, "url") ??
        (items.length === 1 ? field(items[0], "url") : null))
      : null;
  const title = toolLabel(part, done);
  if (error) return { title, status: "error", tone: "error", error };
  if (done) {
    const failed = records(output, "failed");
    return {
      title,
      tone: "done",
      note: failed.length ? `${failed.length} didn't work` : undefined,
      failures: failed.length
        ? failed.map((f) => ({
            id: field(f, "id") ?? "",
            error: field(f, "error") ?? "",
          }))
        : undefined,
      href: found?.startsWith("/app/") ? found : undefined,
    };
  }
  // A call still open once the reply has ended was cut off by Stop.
  return settled
    ? { title, status: "pending", tone: "stopped", note: "Stopped" }
    : { title, status: "running", tone: "running" };
}

/** The icon tile's colour for each state. */
const TONE_TILE: Record<Line["tone"], Tone> = {
  running: "violet",
  done: "success",
  error: "destructive",
  stopped: "warning",
  kept: "muted",
};

/** Where a call stands, at the end of its row. */
function LineStatus({ line }: { line: Line }) {
  switch (line.tone) {
    case "running":
      return (
        <StatusPill tone="violet" dot pulse>
          Running
        </StatusPill>
      );
    case "error":
      return (
        <StatusPill tone="destructive" icon={CircleAlertIcon}>
          Failed
        </StatusPill>
      );
    case "stopped":
      return <StatusPill tone="warning">{line.note ?? "Stopped"}</StatusPill>;
    case "kept":
      return <StatusPill tone="muted">Kept</StatusPill>;
    default:
      return line.note ? (
        <StatusPill tone="warning" icon={CircleAlertIcon}>
          {line.note}
        </StatusPill>
      ) : (
        <span className="grid size-5 shrink-0 place-items-center rounded-full bg-success/12 text-success">
          <CheckIcon className="size-3" aria-hidden="true" />
          <span className="sr-only">Done</span>
        </span>
      );
  }
}

/** A row's expanding panel, fading in and out. */
const PANEL =
  "min-w-0 overflow-hidden transition-opacity duration-(--motion-base) ease-out data-ending-style:opacity-0 data-ending-style:duration-(--motion-fast) data-starting-style:opacity-0";

function json(value: unknown) {
  if (value === undefined) return null;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function Payload({ label, value }: { label: string; value: unknown }) {
  const text = json(value);
  if (!text || text === "{}") return null;
  return (
    <CodeBlock size="sm">
      <CodeBlockHeader>
        <CodeBlockTitle>{label}</CodeBlockTitle>
      </CodeBlockHeader>
      <CodeBlockContent wrap className="max-h-48">
        {text}
      </CodeBlockContent>
    </CodeBlock>
  );
}

/** One tool call; opens to what it was given and what it returned. */
function ToolLine({ part, settled }: { part: ToolPart; settled: boolean }) {
  const line = toLine(part, settled);
  const Icon = toolIcon(getToolName(part));
  const input = "input" in part ? part.input : undefined;
  const output = part.state === "output-available" ? part.output : undefined;
  return (
    <Collapsible className="animate-rise">
      <CollapsibleTrigger className="group/tool flex min-h-12 w-full min-w-0 items-center gap-2.5 px-3 py-2 text-left outline-none transition-colors hover:bg-foreground/5 focus-visible:bg-foreground/5 focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:ring-inset md:min-h-11">
        <span
          aria-hidden="true"
          className={cn(
            "grid size-7 shrink-0 place-items-center rounded-lg [&_svg]:size-3.5",
            toneSoft[TONE_TILE[line.tone]],
          )}
        >
          {line.tone === "running" ? <Spinner /> : <Icon />}
        </span>
        <span
          className={cn(
            "min-w-0 flex-1 truncate text-sm font-semibold",
            line.tone === "kept" || line.tone === "stopped"
              ? "text-muted-foreground"
              : "text-foreground",
          )}
        >
          {line.title}
        </span>
        <LineStatus line={line} />
        <ChevronRightIcon
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground transition-transform duration-(--motion-fast) group-aria-expanded/tool:rotate-90"
        />
      </CollapsibleTrigger>
      <CollapsibleContent className={PANEL}>
        <div className="flex min-w-0 flex-col gap-2 px-3 pt-1 pb-3 text-sm md:pl-12.5">
          {line.error || line.failures ? (
            <p
              role="alert"
              className="rounded-xl border border-destructive/30 px-3 py-2 whitespace-pre-wrap text-destructive"
            >
              {line.error}
              {line.failures?.map((failure, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list
                <span key={index} className="block">
                  <span translate="no">{failure.id}</span>: {failure.error}
                </span>
              ))}
            </p>
          ) : null}
          {line.href ? (
            <Link
              href={line.href}
              className="inline-flex w-fit items-center gap-1 font-bold text-primary underline-offset-4 hover:underline"
            >
              Open {quoted(itemsOf(output)[0]?.title as string | null)}
              <ArrowUpRightIcon className="size-3.5" aria-hidden="true" />
            </Link>
          ) : null}
          <Payload label="Input" value={input} />
          <Payload label="Output" value={output} />
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

function confirmCopy(
  name: string,
  input: unknown,
): {
  question: string;
  detail: string;
  action: string;
  /** What the "no" button says, when "Keep" doesn't fit. */
  cancel?: string;
} {
  if (name === "read_page") {
    return {
      question: "Open this web page?",
      detail: `The assistant put this address together itself, so check that it holds nothing private: ${field(input, "url") ?? ""}`,
      action: "Open page",
      cancel: "Don't open",
    };
  }
  const titles = titlesOf(input, null);
  const title = titles[0] || null;
  const many = titles.length > 1;
  if (name === "stop_cycle_shares") {
    // "Sharing with Priya" is a share the user gave; "Priya's cycle" is one
    // shared with the user, which they leave.
    const giving = titles.filter((t) => t.startsWith("Sharing with")).length;
    const action =
      giving === titles.length
        ? "Stop sharing"
        : giving === 0
          ? "Leave"
          : "Remove";
    const people = titles.map((t) => t.replace(/^Sharing with /, ""));
    const question =
      action === "Stop sharing"
        ? many
          ? `Stop sharing with ${titles.length} people?`
          : `Stop sharing with ${people[0] || "them"}?`
        : action === "Leave"
          ? many
            ? `Leave ${titles.length} cycles?`
            : `Leave ${title ?? "this cycle"}?`
          : `Remove ${titles.length} shares?`;
    return {
      question,
      detail:
        action === "Stop sharing"
          ? "They can't see your cycle from then on, nor their assistant or MCP. Nothing is deleted, and you can share again later."
          : action === "Leave"
            ? "You lose access to their cycle right away. Nothing is deleted on either side."
            : "Each one ends right away. Nothing is deleted on either side.",
      action,
    };
  }
  if (name === "delete_reminder") {
    const scope = field(input, "scope");
    const reach =
      scope === "following"
        ? " This time and every later one in the series go."
        : scope === "all"
          ? " The whole series goes."
          : "";
    return {
      question: `Delete ${them(titles, "revision", true)}?`,
      detail: `${
        many
          ? `${listed(titles)} leave Revise and won't notify you.`
          : "It leaves Revise and won't notify you."
      }${reach}`,
      action: "Delete",
    };
  }
  if (name === "delete_backups") {
    return {
      question: `Delete ${them(titles, "backup", true)}?`,
      detail: `${
        many ? `${listed(titles)} go` : "It goes"
      } to the trash in your Google Drive, where Google keeps ${many ? "them" : "it"} for 30 days. Rewind can't restore from the trash.`,
      action: "Delete",
    };
  }
  if (name === "delete_periods") {
    return {
      question: `Delete ${them(titles, "period", true)}?`,
      detail: `${
        many ? `${listed(titles)} go` : "It goes"
      } for good. Days logged in ${many ? "them" : "it"} stay. There's no undo.`,
      action: "Delete",
    };
  }
  if (name === "restore_backup") {
    return {
      question: `Restore the backup from ${title ?? "Google Drive"}?`,
      detail:
        "Revisions and categories in it go back to how they were then. Anything made since stays. Your revisions are backed up first, so you can undo this by restoring that backup.",
      action: "Restore",
    };
  }
  return {
    question: `Delete ${them(titles, "category", true)}?`,
    detail: `${
      many ? "Their" : "Its"
    } revisions stay; they just leave ${many ? "these categories" : "the category"}. There's no undo.`,
    action: "Delete",
  };
}

/** A delete call asking or delete call asking for the user's OK before it runs. */
function Approval({ part }: { part: ToolPart }) {
  const { chat } = useAssistant();
  if (part.state !== "approval-requested") return null;
  const { approval } = part;
  const input = "input" in part ? part.input : undefined;
  const name = getToolName(part);
  const copy = confirmCopy(name, input);
  const Icon =
    name === "restore_backup"
      ? ArchiveRestoreIcon
      : name === "stop_cycle_shares"
        ? UsersRoundIcon
        : Trash2Icon;
  return (
    <section
      aria-label={copy.question}
      className="flex animate-rise flex-col gap-3 rounded-3xl bg-muted p-4 ring-2 ring-destructive/35 ring-inset"
    >
      <div className="flex min-w-0 gap-3">
        <IconTile icon={Icon} tone="destructive" size="sm" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <StatusPill tone="warning" dot pulse className="self-start">
            Needs your OK
          </StatusPill>
          <p className="line-clamp-2 text-[0.9375rem] font-bold">
            {copy.question}
          </p>
          <p className="text-sm wrap-anywhere text-muted-foreground">
            {copy.detail}
          </p>
        </div>
      </div>
      <div className="flex gap-2 sm:justify-end">
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="rounded-full bg-background max-sm:h-10 max-sm:flex-1"
          onClick={() =>
            chat.addToolApprovalResponse({
              id: approval.id,
              approved: false,
              reason: copy.cancel
                ? "The user said no."
                : "The user chose to keep it.",
            })
          }
        >
          {copy.cancel ?? "Keep"}
        </Button>
        <Button
          type="button"
          size="sm"
          className="rounded-full bg-destructive text-background shadow-none hover:bg-destructive/90 hover:shadow-none focus-visible:ring-destructive/30 max-sm:h-10 max-sm:flex-1"
          onClick={() =>
            chat.addToolApprovalResponse({ id: approval.id, approved: true })
          }
        >
          <Icon data-icon="inline-start" />
          {copy.action}
        </Button>
      </div>
    </section>
  );
}

/** Runs this long fold under one task line, open while it works. */
const TASK_MIN = 3;

/** The rows' frame: an inset grouped list on the muted fill, divided. */
const FRAME =
  "flex min-w-0 flex-col divide-y divide-foreground/7 overflow-hidden rounded-3xl bg-muted";

/**
 * A run of tool calls in a reply, with delete confirmations inline.
 * `settled`: the reply has stopped streaming.
 */
export function ToolActivity({
  parts,
  settled = false,
}: {
  parts: ToolPart[];
  settled?: boolean;
}) {
  const asking = (part: ToolPart) =>
    part.state === "approval-requested" && !part.approval.isAutomatic;
  const calls = parts.filter((part) => !asking(part));
  const approvals = parts
    .filter(asking)
    .map((part) => <Approval key={part.toolCallId} part={part} />);
  const lines = calls.map((part) => (
    <ToolLine key={part.toolCallId} part={part} settled={settled} />
  ));
  if (calls.length < TASK_MIN) {
    return (
      <div className="flex min-w-0 flex-col gap-2">
        {lines.length ? <div className={FRAME}>{lines}</div> : null}
        {approvals}
      </div>
    );
  }
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <TaskGroup calls={calls} settled={settled}>
        {lines}
      </TaskGroup>
      {approvals}
    </div>
  );
}

/** A long run under one line: open while it works, folded once done. */
function TaskGroup({
  calls,
  settled,
  children,
}: {
  calls: ToolPart[];
  settled: boolean;
  children: React.ReactNode;
}) {
  const tones = calls.map((part) => toLine(part, settled).tone);
  const failed = tones.filter((tone) => tone === "error").length;
  const running = tones.includes("running");
  const [open, setOpen] = useState(running);
  // The finished task folds away when the work ends.
  const [wasRunning, setWasRunning] = useState(running);
  if (wasRunning !== running) {
    setWasRunning(running);
    setOpen(running);
  }
  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      className={cn(FRAME, "animate-rise")}
    >
      <CollapsibleTrigger className="group/tool flex min-h-12 w-full min-w-0 items-center gap-2.5 px-3 py-2 text-left outline-none transition-colors hover:bg-foreground/5 focus-visible:bg-foreground/5 focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:ring-inset md:min-h-11">
        <span
          aria-hidden="true"
          className={cn(
            "grid size-7 shrink-0 place-items-center rounded-lg [&_svg]:size-3.5",
            toneSoft[running ? "violet" : failed ? "destructive" : "success"],
          )}
        >
          {running ? <Spinner /> : <WrenchIcon />}
        </span>
        <span className="min-w-0 flex-1 truncate text-sm font-bold tabular-nums">
          {running
            ? `Working through ${calls.length} steps`
            : `Ran ${calls.length} tools`}
        </span>
        {running ? (
          <StatusPill tone="violet" dot pulse>
            {tones.filter((tone) => tone !== "running").length}/{calls.length}
          </StatusPill>
        ) : failed ? (
          <StatusPill tone="destructive" icon={CircleAlertIcon}>
            {failed} failed
          </StatusPill>
        ) : (
          <StatusPill tone="success" icon={CheckIcon}>
            Done
          </StatusPill>
        )}
        <ChevronRightIcon
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground transition-transform duration-(--motion-fast) group-aria-expanded/tool:rotate-90"
        />
      </CollapsibleTrigger>
      <CollapsibleContent className={PANEL}>
        <div className="flex flex-col divide-y divide-foreground/7 border-t border-foreground/7">
          {children}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
