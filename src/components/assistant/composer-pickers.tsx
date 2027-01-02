"use client";

import { Dialog } from "@base-ui/react/dialog";
import {
  BellIcon,
  BotIcon,
  CalendarClockIcon,
  CloudUploadIcon,
  DropletIcon,
  GlobeIcon,
  type LucideIcon,
  SlidersHorizontalIcon,
  TagIcon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  type AssistantListings,
  listAssistantModels,
} from "@/app/app/assistant-actions";
import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentTitle,
} from "@/components/ui/attachment";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Skeleton } from "@/components/ui/skeleton";
import { useFinePointer } from "@/hooks/use-fine-pointer";
import type { AiProvider } from "@/lib/ai-settings";
import { TOOL_PICKS, type ToolPickId } from "@/lib/assistant-picks";
import { cn } from "@/lib/utils";
import type { ModelChoice } from "./assistant-provider";

export const TOOL_ICONS: Record<ToolPickId, LucideIcon> = {
  reminders: BellIcon,
  categories: TagIcon,
  backup: CloudUploadIcon,
  cycle: DropletIcon,
  web: GlobeIcon,
};

/** Space kept above a picker inside the chat. */
const MARGIN = 8;

/**
 * The panel above the composer that `#` and `@` open. Stays open while the
 * user picks several; Esc or Done goes back to the message.
 */
function PickerShell(props: {
  title: string;
  hint: string;
  onClose: () => void;
  children: ReactNode;
}) {
  // The dialog renders here rather than in the body, so it sits on the
  // composer and moves with the chat.
  const [host, setHost] = useState<HTMLElement | null>(null);
  return (
    <div ref={setHost} className="contents">
      {host ? (
        <Dialog.Root
          open
          modal={false}
          onOpenChange={(open, details) => {
            if (open) return;
            // The toolbar buttons toggle it themselves.
            const target =
              details.event instanceof FocusEvent
                ? details.event.relatedTarget
                : details.event.target;
            if (
              target instanceof Element &&
              target.closest("[data-picker-trigger]")
            ) {
              return;
            }
            props.onClose();
          }}
        >
          <Dialog.Portal container={host}>
            <PickerPopup {...props} />
          </Dialog.Portal>
        </Dialog.Root>
      ) : null}
    </div>
  );
}

function PickerPopup({
  title,
  hint,
  onClose,
  children,
}: {
  title: string;
  hint: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const finePointer = useFinePointer();

  // No taller than the room between the chat's header and the composer, so
  // Done and the search field stay reachable in a short window; the list
  // shrinks first.
  useLayoutEffect(() => {
    const el = ref.current;
    const area = el
      ?.closest("[data-assistant-chat]")
      ?.querySelector("[data-assistant-body]");
    if (!el || !area) return;
    const fit = () => {
      const room =
        el.getBoundingClientRect().bottom -
        area.getBoundingClientRect().top -
        MARGIN;
      el.style.maxHeight = `${Math.max(room, 0)}px`;
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(area);
    return () => observer.disconnect();
  }, []);

  return (
    <Dialog.Popup
      ref={ref}
      // On a phone the keyboard waits until the search field is tapped.
      initialFocus={() =>
        finePointer ? (ref.current?.querySelector("input") ?? true) : true
      }
      finalFocus={false}
      onKeyDown={(event) => {
        // Base UI closes it; this keeps the floating window from closing too.
        if (event.key === "Escape") event.stopPropagation();
      }}
      className="absolute inset-x-3 bottom-full z-20 mb-2 flex flex-col overflow-hidden rounded-2xl border bg-popover text-popover-foreground shadow-float ring-1 ring-foreground/5 outline-none animate-in fade-in-0 slide-in-from-bottom-2 duration-(--motion-base) ease-out"
    >
      <div className="flex shrink-0 items-center gap-2 border-b py-2 pr-2 pl-3.5">
        <div className="flex min-w-0 flex-1 flex-col">
          <Dialog.Title className="text-sm font-bold tracking-normal">
            {title}
          </Dialog.Title>
          <p className="truncate text-xs text-muted-foreground">{hint}</p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="max-md:h-10"
          onClick={onClose}
        >
          Done
        </Button>
      </div>
      {children}
    </Dialog.Popup>
  );
}

/** A list that didn't load, which is not the same as an empty one. */
function PickerError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-2 p-4 text-center text-sm text-muted-foreground"
    >
      <p>{message}</p>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="max-md:h-10"
        onClick={onRetry}
      >
        Try again
      </Button>
    </div>
  );
}

export function ToolPicker({
  multiple,
  selected,
  available,
  onToggle,
  onClose,
}: {
  multiple: boolean;
  selected: ToolPickId[];
  /** Why a pick can't be used here, by id; missing means it can. */
  available: Partial<Record<ToolPickId, string>>;
  onToggle: (id: ToolPickId) => void;
  onClose: () => void;
}) {
  const finePointer = useFinePointer();
  return (
    <PickerShell
      title="Choose tools"
      hint={
        multiple
          ? "The assistant uses only these for your next message"
          : "Pick one; type # again for another"
      }
      onClose={onClose}
    >
      <Command className="h-auto min-h-0 flex-1 rounded-none! bg-transparent">
        <CommandInput
          autoFocus={finePointer}
          name="search-tools"
          autoComplete="off"
          spellCheck={false}
          aria-label="Search tools"
          placeholder="Search tools…"
          className="text-base md:text-sm"
        />
        <CommandList className="max-h-72 min-h-0 flex-1">
          <CommandEmpty className="text-muted-foreground">
            No tool by that name.
          </CommandEmpty>
          <CommandGroup>
            {TOOL_PICKS.map((pick) => {
              const Icon = TOOL_ICONS[pick.id];
              const reason = available[pick.id];
              return (
                <CommandItem
                  key={pick.id}
                  value={`${pick.label} ${pick.description}`}
                  data-checked={selected.includes(pick.id)}
                  disabled={!!reason}
                  onSelect={() => onToggle(pick.id)}
                  className="min-h-12 items-center gap-3 rounded-lg md:min-h-10"
                >
                  <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-assistant/10 text-assistant">
                    <Icon className="size-4" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-semibold">{pick.label}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {reason ?? pick.description}
                    </span>
                  </span>
                </CommandItem>
              );
            })}
          </CommandGroup>
        </CommandList>
      </Command>
    </PickerShell>
  );
}

export type MentionPickId = "now" | "agent";

const MENTION_PICKS: {
  id: MentionPickId;
  label: string;
  description: string;
  icon: LucideIcon;
}[] = [
  {
    id: "now",
    label: "Date and time",
    description: "Write the time now into the message",
    icon: CalendarClockIcon,
  },
  {
    id: "agent",
    label: "Agent",
    description: "Every tool on, working the task through on its own",
    icon: BotIcon,
  },
];

/** What `@` opens: the time now, or agent mode for the message. */
export function MentionPicker({
  agent,
  onPick,
  onClose,
}: {
  /** Agent mode is already on for this message. */
  agent: boolean;
  onPick: (id: MentionPickId) => void;
  onClose: () => void;
}) {
  const finePointer = useFinePointer();
  return (
    <PickerShell
      title="Mention"
      hint="@now writes the time · @agent works on its own"
      onClose={onClose}
    >
      <Command className="h-auto min-h-0 flex-1 rounded-none! bg-transparent">
        <CommandInput
          autoFocus={finePointer}
          name="search-mentions"
          autoComplete="off"
          spellCheck={false}
          aria-label="Search mentions"
          placeholder="Search…"
          className="text-base md:text-sm"
        />
        <CommandList className="max-h-72 min-h-0 flex-1">
          <CommandEmpty className="text-muted-foreground">
            No matches.
          </CommandEmpty>
          <CommandGroup>
            {MENTION_PICKS.map((pick) => (
              <CommandItem
                key={pick.id}
                value={`${pick.id} ${pick.label} ${pick.description}`}
                data-checked={pick.id === "agent" && agent}
                onSelect={() => onPick(pick.id)}
                className="min-h-12 items-center gap-3 rounded-lg md:min-h-10"
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-assistant/10 text-assistant">
                  <pick.icon className="size-4" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-semibold">
                    @{pick.id}
                    <span className="ml-1.5 font-normal text-muted-foreground">
                      {pick.label}
                    </span>
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    {pick.description}
                  </span>
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </Command>
    </PickerShell>
  );
}

/** A file or tool riding on the message, with a remove button when editable. */
export function PickChip({
  icon: Icon,
  label,
  onRemove,
  className,
}: {
  icon: LucideIcon;
  label: string;
  onRemove?: () => void;
  className?: string;
}) {
  return (
    <Attachment
      size="xs"
      className={cn(
        "h-7 min-w-0 cursor-default items-center gap-1 rounded-full bg-background",
        className,
      )}
    >
      <AttachmentContent className="flex min-w-0 items-center gap-1.5">
        <Icon className="size-3.5 shrink-0 opacity-80" aria-hidden="true" />
        <AttachmentTitle className="font-semibold">{label}</AttachmentTitle>
      </AttachmentContent>
      {onRemove ? (
        <AttachmentActions>
          <AttachmentAction
            onClick={onRemove}
            aria-label={`Remove ${label}`}
            // A 40px hit area on phones around the small glyph.
            className="relative size-5 text-muted-foreground after:absolute after:-inset-2.5 md:after:-inset-1"
          >
            <XIcon className="size-3" />
          </AttachmentAction>
        </AttachmentActions>
      ) : null}
    </Attachment>
  );
}

/** A model id without its vendor prefix, e.g. `claude-sonnet-4`. */
export function shortModel(id: string) {
  return id.slice(id.lastIndexOf("/") + 1);
}

type Listing = AssistantListings["providers"][number];
type AssistantModels = {
  fallback: AssistantListings["fallback"];
  providers: (Omit<Listing, "listing"> &
    Partial<Awaited<Listing["listing"]>>)[];
};

export function ModelPicker({
  hasImages,
  value,
  onPick,
  onClose,
}: {
  hasImages: boolean;
  value: ModelChoice;
  onPick: (choice: ModelChoice) => void;
  onClose: () => void;
}) {
  const finePointer = useFinePointer();
  const [data, setData] = useState<AssistantModels | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` reloads the list
  useEffect(() => {
    let live = true;
    listAssistantModels(hasImages)
      .then(({ fallback, providers }) => {
        if (!live) return;
        setData({
          fallback,
          providers: providers.map(({ provider, label }) => ({
            provider,
            label,
          })),
        });
        for (const { provider, listing } of providers) {
          Promise.resolve(listing)
            .catch(() => ({ models: [], error: "Couldn't load models." }))
            .then((result) => {
              if (!live) return;
              setData(
                (current) =>
                  current && {
                    ...current,
                    providers: current.providers.map((group) =>
                      group.provider === provider
                        ? { ...group, ...result }
                        : group,
                    ),
                  },
              );
            });
        }
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [attempt, hasImages]);

  const pick = (choice: ModelChoice) => {
    onPick(choice);
    onClose();
  };
  const isOn = (provider: AiProvider, id: string) =>
    value?.provider === provider && value.model === id;

  return (
    <PickerShell
      title="Choose a model"
      hint="Used for this chat from your next message on"
      onClose={onClose}
    >
      <Command className="h-auto min-h-0 flex-1 rounded-none! bg-transparent">
        <CommandInput
          autoFocus={finePointer}
          name="search-models"
          autoComplete="off"
          spellCheck={false}
          aria-label="Search models"
          placeholder="Search models…"
          className="text-base md:text-sm"
        />
        <CommandList className="max-h-72 min-h-0 flex-1">
          {failed && data === null ? (
            <>
              <CommandItem
                value="default from ai settings"
                data-checked={value === null}
                onSelect={() => pick(null)}
                className="min-h-10 rounded-lg md:min-h-8"
              >
                <SlidersHorizontalIcon className="text-muted-foreground" />
                Default
              </CommandItem>
              <PickerError
                message="Couldn't load the models."
                onRetry={() => {
                  setFailed(false);
                  setAttempt((n) => n + 1);
                }}
              />
            </>
          ) : data === null ? (
            <div className="flex flex-col gap-1 p-2">
              {[0, 1, 2].map((n) => (
                <Skeleton key={n} className="h-9 w-full rounded-lg" />
              ))}
            </div>
          ) : data.providers.length === 0 ? (
            <div className="flex flex-col items-center gap-2 p-4 text-center text-sm text-muted-foreground">
              <p>No provider has an API key yet.</p>
              <Link
                href="/app/settings/ai"
                className="font-bold text-primary underline-offset-4 hover:underline"
              >
                Open AI settings
              </Link>
            </div>
          ) : (
            <>
              <CommandEmpty className="text-muted-foreground">
                No model by that name.
              </CommandEmpty>
              <CommandGroup>
                <CommandItem
                  value="default from ai settings"
                  data-checked={value === null}
                  onSelect={() => pick(null)}
                  className="min-h-10 rounded-lg md:min-h-8"
                >
                  <SlidersHorizontalIcon className="text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate">
                    Default
                    {data.fallback ? (
                      <span className="text-muted-foreground">
                        {" "}
                        · {shortModel(data.fallback.model)}
                      </span>
                    ) : null}
                  </span>
                </CommandItem>
              </CommandGroup>
              {data.providers.map((group) => (
                <CommandGroup key={group.provider} heading={group.label}>
                  {group.error ? (
                    <p className="px-2 py-1.5 text-xs text-destructive">
                      {group.error}
                    </p>
                  ) : null}
                  {!group.models ? (
                    <Skeleton className="h-9 w-full rounded-lg" />
                  ) : null}
                  {group.models?.map((model) => (
                    <CommandItem
                      key={model.id}
                      value={`${group.label} ${group.provider} ${model.id} ${model.name ?? ""}`}
                      data-checked={isOn(group.provider, model.id)}
                      onSelect={() =>
                        pick({
                          label: group.label,
                          provider: group.provider,
                          model: model.id,
                        })
                      }
                      className="min-h-10 rounded-lg md:min-h-8"
                    >
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate">
                          {model.name ?? shortModel(model.id)}
                        </span>
                        {model.name ? (
                          <span className="truncate text-xs text-muted-foreground">
                            {model.id}
                          </span>
                        ) : null}
                      </span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              ))}
            </>
          )}
        </CommandList>
      </Command>
    </PickerShell>
  );
}

export type SelectionItem = {
  key: string;
  icon: LucideIcon;
  label: string;
  onRemove?: () => void;
  className?: string;
};

/**
 * What goes with a message, short: the first couple of items, then a
 * "+N more" that opens the whole list.
 */
export function SelectionList({
  items,
  limit = 2,
  className,
}: {
  items: SelectionItem[];
  limit?: number;
  className?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  if (items.length === 0) return null;
  const hidden = items.length - limit;
  const shown = expanded || hidden <= 0 ? items : items.slice(0, limit);
  return (
    <div className={cn("flex flex-wrap items-center gap-1.5", className)}>
      {shown.map(({ key, ...item }) => (
        <PickChip key={key} {...item} />
      ))}
      {hidden > 0 ? (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
          // 40px tall to touch on phones, without growing the chip row.
          className="relative inline-flex h-7 items-center rounded-full px-2.5 text-xs font-bold text-muted-foreground outline-none after:absolute after:-inset-y-1.5 after:inset-x-0 hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 md:after:hidden"
        >
          {expanded ? "Show less" : `+${hidden} more`}
        </button>
      ) : null}
    </div>
  );
}
