"use client";

import {
  type FileUIPart,
  isTextUIPart,
  isToolUIPart,
  type UIMessage,
} from "ai";
import {
  ArrowLeftIcon,
  ArrowUpIcon,
  AtSignIcon,
  BotIcon,
  CheckIcon,
  ChevronDownIcon,
  CircleAlertIcon,
  CircleStopIcon,
  ClockIcon,
  CopyIcon,
  FolderTreeIcon,
  GlobeIcon,
  HashIcon,
  HistoryIcon,
  ImageIcon,
  ListChecksIcon,
  type LucideIcon,
  MapPinIcon,
  Maximize2Icon,
  Minimize2Icon,
  RefreshCcwIcon,
  Settings2Icon,
  SparklesIcon,
  SquareArrowOutUpRightIcon,
  SquarePenIcon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { InlineError } from "@/components/app/inline-error";
import { findNavItem } from "@/components/app/nav-config";
import { Illustration } from "@/components/brand/illustrations";
import { IconTile, StatusPill } from "@/components/brand/primitives";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from "@/components/ui/input-group";
import {
  Message,
  MessageContent,
  MessageFooter,
} from "@/components/ui/message";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller";
import { useDateFormat } from "@/components/use-date-format";
import { useFinePointer } from "@/hooks/use-fine-pointer";
import { useIsMobile } from "@/hooks/use-mobile";
import { chatHasImages, providerLabel } from "@/lib/ai-settings";
import {
  AGENT_TOKEN,
  hasToken,
  type MessageMetadata,
  readMetadata,
  splitTokens,
  TOOL_PICKS,
  type ToolPickId,
  tokenPattern,
  toolToken,
} from "@/lib/assistant-picks";
import { nowText } from "@/lib/date-format";
import { IMAGE_TYPES } from "@/lib/uploads";
import { cn } from "@/lib/utils";
import {
  ASSISTANT_PATH,
  type DraftImage,
  useAssistant,
} from "./assistant-provider";
import { ChatHistory } from "./chat-history";
import {
  ImageStrip,
  imageParts,
  imagesIn,
  MAX_IMAGES,
  useDraftImages,
} from "./composer-images";
import {
  MentionPicker,
  type MentionPickId,
  ModelPicker,
  type SelectionItem,
  SelectionList,
  shortModel,
  TOOL_ICONS,
  ToolPicker,
} from "./composer-pickers";
import { isPlanPart, PlanCard, type PlanPart } from "./plan-card";
import {
  isQuestionPart,
  pendingQuestions,
  QuestionCard,
  stopQuestions,
} from "./question-card";
import { ReplyMarkdown } from "./reply-markdown";
import { messageSources, SourceList } from "./sources";
import { pendingApprovals, ToolActivity, type ToolPart } from "./tool-row";
import { ResizeHandles, useWindowFrame } from "./window-frame";

/**
 * The assistant: a round launcher at the bottom right of the page, opening a
 * bottom drawer on phones and a floating chat window above it from `md` up.
 * The chat lives in the provider, so a reply keeps streaming while closed.
 * The assistant page shows the same chat, so neither appears there.
 */
export function AssistantPanel() {
  const isMobile = useIsMobile();
  const { onPage } = useAssistant();
  if (onPage) return null;
  return (
    <>
      <AssistantLauncher />
      {isMobile ? <MobileDrawer /> : <FloatingWindow />}
    </>
  );
}

/** Whether the chat is working (`busy`) or waiting on the user (`waiting`
 * approvals or questions), for the launcher's and header's dot. */
export function useAssistantAttention() {
  const { chat } = useAssistant();
  const busy = chat.status === "submitted" || chat.status === "streaming";
  const waiting =
    pendingApprovals(chat.messages).length +
    pendingQuestions(chat.messages).length;
  return { busy, waiting };
}

function AssistantLauncher() {
  const { open, setOpen } = useAssistant();
  // Phones reach the assistant from the tab bar and the Create sheet.
  const { busy, waiting } = useAssistantAttention();

  return (
    <button
      type="button"
      aria-label={open ? "Close assistant" : "Open assistant"}
      aria-expanded={open}
      data-assistant-launcher=""
      title="Assistant (Ctrl J)"
      onClick={() => setOpen((value) => !value)}
      data-open={open ? "" : undefined}
      className={cn(
        "group/launcher pressable fixed z-40 grid size-12 place-items-center rounded-full bg-assistant text-primary-foreground shadow-float ring-1 ring-foreground/10 outline-none hover:shadow-lift hover:brightness-110 focus-visible:ring-3 focus-visible:ring-ring/50",
        "right-[max(--spacing(4),env(safe-area-inset-right))] md:right-[calc(--spacing(6)+env(safe-area-inset-right))] md:bottom-[calc(--spacing(6)+env(safe-area-inset-bottom))]",
        "bottom-[calc(--spacing(20)+env(safe-area-inset-bottom))] max-md:hidden",
        // Open, it steps back to a plain close button beside the window.
        open &&
          "bg-background text-foreground ring-border hover:bg-muted max-md:hidden",
      )}
    >
      {/* Working: a soft halo breathes around the button while closed. */}
      {!open && busy ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 animate-ping rounded-full bg-assistant/40 [animation-duration:2s]"
        />
      ) : null}
      {/* The two icons swap with a quarter turn. */}
      <SparklesIcon
        className="col-start-1 row-start-1 size-5 transition-[transform,opacity] duration-(--motion-base) ease-snap group-data-open/launcher:scale-50 group-data-open/launcher:-rotate-90 group-data-open/launcher:opacity-0"
        aria-hidden="true"
      />
      <ChevronDownIcon
        className="col-start-1 row-start-1 size-5 scale-50 rotate-90 opacity-0 transition-[transform,opacity] duration-(--motion-base) ease-snap group-data-open/launcher:scale-100 group-data-open/launcher:rotate-0 group-data-open/launcher:opacity-100"
        aria-hidden="true"
      />
      {!open && (busy || waiting > 0) ? (
        <span
          aria-hidden="true"
          className={cn(
            "absolute -top-0.5 -right-0.5 size-3.5 animate-pop rounded-full ring-2 ring-background",
            waiting > 0 ? "bg-warning" : "bg-success",
          )}
        />
      ) : null}
    </button>
  );
}

/** The composer of the chat on screen. */
const composerField = () =>
  document.querySelector<HTMLTextAreaElement>("[data-assistant-chat] textarea");

function MobileDrawer() {
  const { open, setOpen, draft } = useAssistant();
  // Opened with a question ready (Home's "Ask your revisions"): straight to the
  // composer, so it can be sent or added to. Otherwise the keyboard waits.
  const drafted = draft.input.trim().length > 0;
  return (
    <Drawer open={open} onOpenChange={setOpen} showSwipeHandle>
      <DrawerContent
        initialFocus={drafted ? composerField : undefined}
        className="h-[88dvh] rounded-t-3xl pb-[env(safe-area-inset-bottom)]"
      >
        <DrawerTitle className="sr-only">Assistant</DrawerTitle>
        <DrawerDescription className="sr-only">
          Ask about your revisions.
        </DrawerDescription>
        <AssistantChat />
      </DrawerContent>
    </Drawer>
  );
}

/** The chat window floating just above the launcher; Esc closes it. */
function FloatingWindow() {
  const { open } = useAssistant();
  return open ? <OpenWindow /> : null;
}

/** Moved by its header, resized from its edges; double-click resets it. */
function OpenWindow() {
  const { setOpen } = useAssistant();
  const ref = useRef<HTMLElement>(null);
  const { frame, onDragStart, onResizeStart, toggleSize } = useWindowFrame(ref);

  // However it closes (Esc, ×, the shortcut), focus inside goes back to the
  // launcher rather than getting lost.
  useLayoutEffect(() => {
    const box = ref.current;
    return () => {
      if (!box?.contains(document.activeElement)) return;
      document
        .querySelector<HTMLElement>("[data-assistant-launcher]")
        ?.focus({ preventScroll: true });
    };
  }, []);

  return (
    <section
      ref={ref}
      aria-label="Assistant"
      style={
        frame
          ? {
              left: frame.x,
              top: frame.y,
              right: "auto",
              bottom: "auto",
              width: frame.w,
              height: frame.h,
            }
          : undefined
      }
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.defaultPrevented) {
          event.preventDefault();
          setOpen(false);
        }
      }}
      className={cn(
        "fixed right-[calc(--spacing(6)+env(safe-area-inset-right))] bottom-[calc(--spacing(22)+env(safe-area-inset-bottom))] z-40 hidden origin-bottom-right flex-col overflow-hidden rounded-3xl border bg-background shadow-float ring-1 ring-foreground/5 animate-in fade-in-0 zoom-in-95 slide-in-from-bottom-2 duration-(--motion-base) ease-out md:flex",
        !frame && "h-[min(42rem,calc(100svh_-_--spacing(28)))] w-[25rem]",
      )}
    >
      <ResizeHandles onResizeStart={onResizeStart} />
      <AssistantChat
        frame={{ moved: !!frame, onDragStart, onToggleSize: toggleSize }}
      />
    </section>
  );
}

/** The floating window's controls; the drawer on phones has none. */
type WindowControls = {
  /** Moved or resized away from the default spot. */
  moved: boolean;
  onDragStart: (event: React.PointerEvent<HTMLElement>) => void;
  onToggleSize: () => void;
};

/**
 * The chat itself: in the drawer, the floating window (`frame`), or filling
 * the assistant page (`page`), where it has no close and reads wider.
 */
export function AssistantChat({
  frame,
  page = false,
}: {
  frame?: WindowControls;
  page?: boolean;
}) {
  const { chat, chatId, setOpen, reset, ready, draft } = useAssistant();
  const { messages, status, error, sendMessage, stop, regenerate } = chat;
  // Tools (`#`) and images going with the next message.
  const { input, setInput, tools, setTools, images, setImages } = draft;
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [history, setHistory] = useState(false);
  // The reply the user stopped, so it reads "Stopped" rather than complete.
  const [stoppedId, setStoppedId] = useState<string | null>(null);
  const busy = status === "submitted" || status === "streaming";
  const last = messages[messages.length - 1];
  const approvals = pendingApprovals(messages);
  const questions = pendingQuestions(messages);
  const waiting = approvals.length + questions.length;

  // Ready to type on open, after anything already drafted (Home's "Ask your
  // revisions" opens the chat with its question in the composer).
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    // Not on a phone, where focus raises the keyboard over the chat, unless
    // something is already drafted.
    const coarse = !window.matchMedia("(pointer: fine)").matches;
    if (coarse && el.value.trim().length === 0) {
      // Focus still moves into the chat, for a tablet with a keyboard.
      el.closest<HTMLElement>("[data-assistant-chat]")?.focus();
      return;
    }
    el.focus();
    const end = el.value.length;
    el.setSelectionRange(end, end);
  }, []);

  // Messages already here when the chat appears (or another chat opens)
  // show as they are; only new ones rise in, once. A new chat gets its id
  // with its first message, which should still rise.
  const [shown, setShown] = useState(() => ({
    chatId,
    ids: new Set(messages.map((message) => message.id)),
  }));
  if (shown.chatId !== chatId) {
    const opened = shown.chatId !== null || messages.length > 1;
    setShown({
      chatId,
      ids: opened ? new Set(messages.map((message) => message.id)) : shown.ids,
    });
  }

  const uploading = images.some((image) => image.state === "uploading");
  const attached = imageParts(images);

  function ask(text: string) {
    if ((!text && attached.length === 0) || busy || waiting > 0) return;
    if (uploading) return;
    const metadata: MessageMetadata = {};
    if (tools.length) metadata.tools = tools;
    if (hasToken(text, AGENT_TOKEN)) metadata.agent = true;
    sendMessage({ text, files: attached, metadata });
    setTools([]);
    setImages([]);
    setHistory(false);
  }

  function send() {
    const text = input.trim();
    if ((!text && attached.length === 0) || busy || waiting > 0 || uploading) {
      return;
    }
    ask(text);
    setInput("");
  }

  function halt() {
    if (last?.role === "assistant") setStoppedId(last.id);
    // Waiting on questions rather than streaming: end the turn there.
    if (!busy && questions.length > 0) stopQuestions(chat, chatId, questions);
    else stop();
  }

  /**
   * A reply that already ran tools picks up where it stopped: regenerating
   * would drop their results and run them again (a second reminder, the
   * same one twice). A reply that ran nothing is asked for again from scratch.
   */
  function retry() {
    setStoppedId(null);
    const ranTools =
      last?.role === "assistant" &&
      last.parts.some(
        (part) =>
          isToolUIPart(part) &&
          (part.state === "output-available" ||
            part.state === "output-error" ||
            part.state === "output-denied"),
      );
    if (ranTools) void sendMessage();
    else void regenerate();
  }

  const replyState = (message: UIMessage): ReplyState => {
    if (message.id !== last?.id) return "complete";
    if (busy) return "streaming";
    if (error) return "error";
    return message.id === stoppedId ? "stopped" : "complete";
  };

  const subtitle = busy
    ? "Thinking…"
    : ready === false
      ? "Not set up yet"
      : "Ask anything about your revisions";

  // Round buttons: filled for the chat's own actions, plain for the window's.
  const iconButton =
    "rounded-full text-muted-foreground max-md:size-10 md:size-8";
  const roundButton =
    "rounded-full bg-secondary text-primary hover:bg-secondary/80 hover:text-primary max-md:size-10 md:size-8";

  return (
    <div
      data-assistant-chat=""
      tabIndex={-1}
      className="hue-assistant flex min-h-0 flex-1 flex-col bg-background outline-none"
    >
      {/* biome-ignore lint/a11y/noStaticElementInteractions: a pointer drag handle; the window's buttons stay the controls. */}
      <header
        onPointerDown={frame?.onDragStart}
        onDoubleClick={(event) => {
          if ((event.target as Element).closest("button, a")) return;
          frame?.onToggleSize();
        }}
        title={frame ? "Drag to move, double-click to resize" : undefined}
        className={cn(
          "flex h-16 shrink-0 items-center gap-1.5 border-b border-foreground/6 px-3",
          page && "sm:px-4 lg:px-6",
          frame && "cursor-grab touch-none select-none active:cursor-grabbing",
        )}
      >
        {history ? (
          <Button
            variant="ghost"
            size="icon-sm"
            className={iconButton}
            aria-label="Back to chat"
            onClick={() => setHistory(false)}
          >
            <ArrowLeftIcon />
          </Button>
        ) : (
          <AssistantMark busy={busy} />
        )}
        <div className="flex min-w-0 flex-1 flex-col px-1.5">
          <h2 className="truncate text-[1.0625rem] font-bold tracking-tight">
            {history ? "Recent chats" : "Assistant"}
          </h2>
          {history ? null : (
            <p className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
              <span aria-hidden="true" className="relative flex size-1.5">
                {busy ? (
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-assistant opacity-60" />
                ) : null}
                <span
                  className={cn(
                    "relative inline-flex size-1.5 rounded-full",
                    ready === false
                      ? "bg-warning"
                      : busy
                        ? "bg-assistant"
                        : "bg-success",
                  )}
                />
              </span>
              <span className="truncate">{subtitle}</span>
            </p>
          )}
        </div>
        {history ? null : (
          <Button
            variant="ghost"
            size="icon-sm"
            // The page lists recent chats beside the chat from `lg` up.
            className={cn(roundButton, page && "lg:hidden")}
            aria-label="Recent chats"
            title="Recent chats"
            onClick={() => setHistory(true)}
          >
            <HistoryIcon />
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon-sm"
          className={roundButton}
          aria-label="New chat"
          title="New chat"
          disabled={messages.length === 0 && !history}
          onClick={() => {
            reset();
            setHistory(false);
            inputRef.current?.focus();
          }}
        >
          <SquarePenIcon />
        </Button>
        {frame ? (
          <Button
            variant="ghost"
            size="icon-sm"
            className={iconButton}
            aria-label={frame.moved ? "Reset window" : "Make bigger"}
            title={frame.moved ? "Reset size and position" : "Make bigger"}
            onClick={frame.onToggleSize}
          >
            {frame.moved ? <Minimize2Icon /> : <Maximize2Icon />}
          </Button>
        ) : null}
        {page ? null : (
          <>
            <Button
              variant="ghost"
              size="icon-sm"
              className={iconButton}
              aria-label="Open as page"
              title="Open as page"
              render={<Link href={ASSISTANT_PATH} />}
              nativeButton={false}
            >
              <SquareArrowOutUpRightIcon />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              className={iconButton}
              aria-label="Close assistant"
              title="Close (Ctrl J)"
              onClick={() => setOpen(false)}
            >
              <XIcon />
            </Button>
          </>
        )}
      </header>

      <div
        data-assistant-body=""
        className="relative flex min-h-0 flex-1 flex-col"
      >
        {history || messages.length === 0 ? (
          <div
            className={cn(
              "min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4",
              page && "sm:px-6 sm:py-6 lg:px-8",
            )}
          >
            <div
              className={cn(
                "flex min-h-full flex-col",
                page && "mx-auto w-full max-w-3xl",
              )}
            >
              {history ? (
                <ChatHistory
                  onOpened={() => {
                    setHistory(false);
                    inputRef.current?.focus();
                  }}
                />
              ) : (
                <EmptyState ready={ready} onPick={ask} />
              )}
            </div>
          </div>
        ) : (
          // Follows the reply at the live edge; a new question settles near
          // the top with its reply streaming in under it.
          <MessageScrollerProvider autoScroll>
            <MessageScroller>
              <MessageScrollerViewport
                aria-label="Messages"
                className={cn("px-4 py-4", page && "sm:px-6 sm:py-6 lg:px-8")}
              >
                <MessageScrollerContent
                  className={cn("gap-5", page && "mx-auto w-full max-w-3xl")}
                >
                  {messages.map((message) => (
                    <MessageScrollerItem
                      key={message.id}
                      messageId={message.id}
                      scrollAnchor={message.role === "user"}
                    >
                      <ChatMessage
                        fresh={!shown.ids.has(message.id)}
                        message={message}
                        state={replyState(message)}
                        error={error ? errorText(error) : undefined}
                        onRetry={retry}
                      />
                    </MessageScrollerItem>
                  ))}
                  {status === "submitted" && last?.role !== "assistant" ? (
                    <MessageScrollerItem>
                      <Thinking />
                    </MessageScrollerItem>
                  ) : null}
                  {error && last?.role !== "assistant" ? (
                    <MessageScrollerItem>
                      <ChatError error={error} onRetry={retry} />
                    </MessageScrollerItem>
                  ) : null}
                </MessageScrollerContent>
              </MessageScrollerViewport>
              <MessageScrollerButton
                variant="outline"
                className="size-10 rounded-full bg-background shadow-float md:size-9"
              />
            </MessageScroller>
          </MessageScrollerProvider>
        )}
        <output className="sr-only">
          {busy
            ? "Assistant is responding"
            : waiting > 0
              ? [
                  approvals.length > 0
                    ? "An action is waiting for approval"
                    : "",
                  questions.length > 0 ? "The assistant has a question" : "",
                ]
                  .filter(Boolean)
                  .join(". ")
              : ""}
        </output>
      </div>

      <div
        className={cn(
          "relative shrink-0 px-3 pt-1 pb-3 md:pb-3.5",
          page && "mx-auto w-full max-w-3xl sm:px-6 sm:pb-6 lg:px-8",
        )}
      >
        {waiting > 0 ? (
          <div className="mb-2 flex animate-rise flex-wrap items-center gap-2 rounded-full bg-muted py-1.5 pr-1.5 pl-4 text-sm ring-1 ring-warning/40 ring-inset">
            <span className="relative flex size-2 shrink-0" aria-hidden="true">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-warning opacity-60" />
              <span className="relative inline-flex size-2 rounded-full bg-warning" />
            </span>
            <span className="min-w-0 flex-1 py-1 font-semibold tabular-nums">
              Answer above to continue
            </span>
          </div>
        ) : null}
        <Composer
          inputRef={inputRef}
          value={input}
          onChange={setInput}
          onSend={send}
          onStop={halt}
          busy={busy}
          stoppable={!busy && questions.length > 0}
          blocked={waiting > 0}
          tools={tools}
          setTools={setTools}
          images={images}
          setImages={setImages}
        />
      </div>
    </div>
  );
}

type Picker = {
  kind: "#" | "@" | "model";
  /** Where tokens go in the message, and where its caret goes back to. */
  caret: number;
  picked: boolean;
  /** Opened by typing `#` or `@` rather than with a button. */
  typed?: boolean;
};

/** The message with one token taken out, and the space it leaves tidied. */
function withoutToken(text: string, token: string) {
  return text
    .replace(tokenPattern(token), "$1")
    .replace(/ {2,}/g, " ")
    .replace(/^ /, "");
}

function Composer({
  inputRef,
  value,
  onChange,
  onSend,
  onStop,
  busy,
  stoppable,
  blocked,
  tools,
  setTools,
  images,
  setImages,
}: {
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  onStop: () => void;
  busy: boolean;
  /** Waiting on questions, which Stop ends without a reply. */
  stoppable: boolean;
  blocked: boolean;
  tools: ToolPickId[];
  setTools: React.Dispatch<React.SetStateAction<ToolPickId[]>>;
  images: DraftImage[];
  setImages: React.Dispatch<React.SetStateAction<DraftImage[]>>;
}) {
  const { chat, webSearch, model, setModel } = useAssistant();
  const finePointer = useFinePointer();
  const [hint, setHint] = useState<"uploading" | "blocked" | null>(null);
  const dateFormat = useDateFormat();
  const pickRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const draftImages = useDraftImages(images, setImages);
  const pathname = usePathname();
  const section = findNavItem(pathname)?.label;
  const [picker, setPicker] = useState<Picker | null>(null);
  const mirrorRef = useRef<HTMLDivElement>(null);
  const ready = images.some((image) => image.state === "done");
  const uploading = images.some((image) => image.state === "uploading");

  const note =
    hint === "uploading" && uploading
      ? "Images are still uploading. Send again in a moment."
      : hint === "blocked" && blocked
        ? "Answer or review above before sending."
        : "";
  // The reason is gone: it mustn't come back by itself later.
  if (hint && !note) setHint(null);

  /** Send, or say why not; an empty message just returns to the field. */
  function submit() {
    if (busy) return;
    if (uploading) return setHint("uploading");
    if (!value.trim() && !ready) return inputRef.current?.focus();
    if (blocked) return setHint("blocked");
    setHint(null);
    onSend();
  }

  const agent = hasToken(value, AGENT_TOKEN);
  const tokens = [...tools.map(toolToken), ...(agent ? [AGENT_TOKEN] : [])];

  const unavailable: Partial<Record<ToolPickId, string>> = {};
  if (webSearch.available === false) {
    unavailable.web = "Set up web search in AI settings";
  }

  function caretTo(caret: number) {
    requestAnimationFrame(() => {
      const el = inputRef.current;
      el?.focus();
      el?.setSelectionRange(caret, caret);
    });
  }

  function openPicker(kind: Picker["kind"]) {
    const caret = inputRef.current?.selectionStart ?? value.length;
    setPicker({ kind, caret, picked: false });
  }

  /** Back to the message; a `#` that picked nothing is typed after all. */
  function closePicker() {
    if (!picker) return;
    let caret = picker.caret;
    if (!picker.picked && picker.typed && picker.kind !== "model") {
      onChange(value.slice(0, caret) + picker.kind + value.slice(caret));
      caret += 1;
    }
    setPicker(null);
    caretTo(caret);
  }

  /**
   * Writes the token into the message where the picker opened. Typing `/`
   * or `#` picks one and goes back to writing; the buttons pick several.
   */
  function insert(token: string) {
    if (!picker) return;
    const at = Math.min(picker.caret, value.length);
    const before = value.slice(0, at);
    const lead = before && !/\s$/.test(before) ? " " : "";
    const text = `${lead}${token} `;
    onChange(before + text + value.slice(at));
    if (picker.typed) {
      setPicker(null);
      caretTo(at + text.length);
    } else {
      setPicker({ ...picker, caret: at + text.length, picked: true });
    }
  }

  /** Picking something already in the message from a typed `/` or `#`. */
  function keepTyping() {
    if (!picker) return;
    setPicker(null);
    caretTo(picker.caret);
  }

  function remove(token: string) {
    const next = withoutToken(value, token);
    onChange(next);
    setPicker(
      (current) =>
        current && {
          ...current,
          caret: Math.min(current.caret, next.length),
          picked: true,
        },
    );
  }

  function toggleTool(id: ToolPickId) {
    if (tools.includes(id)) {
      if (picker?.typed) return keepTyping();
      remove(toolToken(id));
      setTools((list) => list.filter((item) => item !== id));
      return;
    }
    insert(toolToken(id));
    setTools((list) => [...list, id]);
  }

  /** `@now` writes the time itself; `@agent` is a token, toggled. */
  function pickMention(id: MentionPickId) {
    if (id === "now") return insert(nowText(dateFormat));
    if (agent) {
      if (picker?.typed) return keepTyping();
      remove(AGENT_TOKEN);
      return;
    }
    insert(AGENT_TOKEN);
  }

  /** Typing over a token drops what it named. */
  function syncPicks(text: string) {
    setTools((list) => list.filter((id) => hasToken(text, toolToken(id))));
  }

  const selection: SelectionItem[] = [
    ...(section
      ? [
          {
            key: "section",
            icon: MapPinIcon,
            label: `On ${section}`,
            className: "border-transparent bg-muted text-muted-foreground",
          },
        ]
      : []),
    ...tools.map((id) => ({
      key: id,
      icon: TOOL_ICONS[id],
      label: toolToken(id),
      className: "border-primary/25 bg-primary/8 text-primary",
      onRemove: () => {
        onChange(withoutToken(value, toolToken(id)));
        setTools((list) => list.filter((item) => item !== id));
      },
    })),
    ...(agent
      ? [
          {
            key: "agent",
            icon: BotIcon,
            label: AGENT_TOKEN,
            className: "border-primary/25 bg-primary/8 text-primary",
            onRemove: () => onChange(withoutToken(value, AGENT_TOKEN)),
          },
        ]
      : []),
  ];

  const field =
    "px-4.5 pt-3 pb-1 text-base leading-6 whitespace-pre-wrap wrap-break-word md:text-[0.9375rem] md:leading-6";

  return (
    <>
      {picker?.kind === "#" ? (
        <ToolPicker
          multiple={!picker.typed}
          selected={tools}
          available={unavailable}
          onToggle={toggleTool}
          onClose={closePicker}
        />
      ) : picker?.kind === "@" ? (
        <MentionPicker
          agent={agent}
          onPick={pickMention}
          onClose={closePicker}
        />
      ) : picker?.kind === "model" ? (
        <ModelPicker
          hasImages={ready || chatHasImages(chat.messages)}
          value={model}
          onPick={setModel}
          onClose={closePicker}
        />
      ) : null}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node)) {
            setDragging(false);
          }
        }}
        onDrop={(event) => {
          setDragging(false);
          const dropped = imagesIn(event.dataTransfer.files);
          if (dropped.length === 0) return;
          event.preventDefault();
          draftImages.add(dropped);
        }}
      >
        <input
          ref={pickRef}
          type="file"
          accept={IMAGE_TYPES.join(",")}
          multiple
          hidden
          onChange={(event) => {
            draftImages.add(imagesIn(event.target.files));
            event.target.value = "";
          }}
        />
        <InputGroup
          className={cn(
            // A floating rounded field: no hairline, a soft lift.
            "rounded-[1.625rem] border-transparent bg-background shadow-float ring-1 ring-foreground/8 transition-[border-color,box-shadow] duration-(--motion-base) has-[[data-slot=input-group-control]:focus-visible]:border-transparent has-[[data-slot=input-group-control]:focus-visible]:ring-2 has-[[data-slot=input-group-control]:focus-visible]:ring-primary/40 dark:bg-background dark:ring-foreground/14",
            dragging && "border-dashed border-primary ring-3 ring-primary/25",
          )}
        >
          <output
            className={
              note
                ? "block w-full px-4 pt-2.5 text-xs font-semibold text-muted-foreground"
                : "sr-only"
            }
          >
            {note}
          </output>
          {selection.length > 0 || images.length > 0 ? (
            <InputGroupAddon
              align="block-start"
              className="flex-col items-start gap-2 px-3.5 pt-3"
            >
              <ImageStrip images={images} onRemove={draftImages.remove} />
              <SelectionList items={selection} />
            </InputGroupAddon>
          ) : null}
          <div className="relative w-full">
            {/* Tokens are highlighted on a copy of the text behind the field,
              laid out the same way, since a textarea can't style its text. */}
            <div
              ref={mirrorRef}
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute inset-0 overflow-hidden text-transparent",
                field,
              )}
            >
              {splitTokens(value, tokens).map((part, index) =>
                part.token ? (
                  <mark
                    // biome-ignore lint/suspicious/noArrayIndexKey: parts have no identity
                    key={index}
                    className="rounded-md bg-primary/15 text-transparent"
                  >
                    {part.text}
                  </mark>
                ) : (
                  // biome-ignore lint/suspicious/noArrayIndexKey: parts have no identity
                  <span key={index}>{part.text}</span>
                ),
              )}
              {"​"}
            </div>
            <InputGroupTextarea
              ref={inputRef}
              rows={1}
              name="message"
              autoComplete="off"
              enterKeyHint={finePointer ? "send" : "enter"}
              value={value}
              aria-label="Message the assistant"
              aria-haspopup="dialog"
              placeholder={
                dragging
                  ? "Drop images to add them"
                  : "Ask anything · # tools · @ now or agent…"
              }
              onScroll={(event) => {
                if (mirrorRef.current) {
                  mirrorRef.current.scrollTop = event.currentTarget.scrollTop;
                }
              }}
              onChange={(event) => {
                const el = event.target;
                const next = el.value;
                const caret = el.selectionStart;
                const typed =
                  next.length === value.length + 1 ? next[caret - 1] : null;
                // `#` or `@` starting a word opens its picker; what is
                // picked is written into the message.
                if (
                  (typed === "#" || typed === "@") &&
                  (caret === 1 || /\s/.test(next[caret - 2]))
                ) {
                  onChange(next.slice(0, caret - 1) + next.slice(caret));
                  setPicker({
                    kind: typed,
                    caret: caret - 1,
                    picked: false,
                    typed: true,
                  });
                  return;
                }
                onChange(next);
                syncPicks(next);
              }}
              onPaste={(event) => {
                const pasted = imagesIn(event.clipboardData.files);
                if (pasted.length === 0) return;
                event.preventDefault();
                draftImages.add(pasted);
              }}
              onKeyDown={(event) => {
                // With a mouse or keyboard Enter sends and Shift+Enter breaks the
                // line; on a phone Enter breaks the line and Send sends.
                // Ctrl or ⌘ with Enter sends either way (a tablet's keyboard).
                if (
                  event.key === "Enter" &&
                  (event.ctrlKey ||
                    event.metaKey ||
                    (finePointer && !event.shiftKey)) &&
                  !event.nativeEvent.isComposing
                ) {
                  event.preventDefault();
                  submit();
                }
              }}
              className={cn("relative max-h-40 min-h-12", field)}
            />
          </div>
          <InputGroupAddon align="block-end" className="gap-0.5 px-2 pb-2">
            <ToolbarToggle
              trigger
              icon={HashIcon}
              pressed={picker?.kind === "#"}
              title="Choose tools (#)"
              onClick={() => (picker ? closePicker() : openPicker("#"))}
            />
            <ToolbarToggle
              trigger
              icon={AtSignIcon}
              pressed={picker?.kind === "@"}
              title="Date and time or agent mode (@)"
              onClick={() => (picker ? closePicker() : openPicker("@"))}
            />
            <ToolbarToggle
              icon={ImageIcon}
              pressed={false}
              title="Add images (or paste them)"
              disabled={images.length >= MAX_IMAGES}
              onClick={() => pickRef.current?.click()}
            />
            <WebSearchToggle />
            <div className="ml-auto flex min-w-0 items-center gap-1">
              <InputGroupButton
                data-picker-trigger=""
                aria-haspopup="dialog"
                aria-expanded={picker?.kind === "model"}
                title={
                  model
                    ? `${providerLabel(model.provider, model.label)} · ${model.model}`
                    : "Model from AI settings"
                }
                onClick={() => (picker ? closePicker() : openPicker("model"))}
                className={cn(
                  "h-10 min-w-0 rounded-full px-2.5 text-xs font-semibold text-muted-foreground md:h-8",
                  picker?.kind === "model" && "bg-muted text-foreground",
                )}
              >
                <span className="max-w-28 truncate">
                  {model ? shortModel(model.model) : "Default model"}
                </span>
                <ChevronDownIcon className="shrink-0" />
              </InputGroupButton>
              {busy || stoppable ? (
                <InputGroupButton
                  size="icon-sm"
                  variant="default"
                  className="relative size-10 shrink-0 rounded-full bg-foreground text-background hover:bg-foreground/85 md:size-9"
                  aria-label="Stop"
                  title="Stop"
                  onClick={onStop}
                >
                  {/* A turning arc around the stop square says it's working. */}
                  {busy ? (
                    <span
                      aria-hidden="true"
                      className="absolute -inset-1 animate-spin rounded-full border-2 border-assistant/25 border-t-assistant [animation-duration:1.2s]"
                    />
                  ) : null}
                  <span className="size-3 rounded-[3px] bg-current" />
                </InputGroupButton>
              ) : (
                <InputGroupButton
                  type="submit"
                  size="icon-sm"
                  variant="default"
                  className="pressable size-10 shrink-0 rounded-full disabled:shadow-none md:size-9 [&_svg]:size-4.5 [&_svg]:stroke-[2.75]"
                  aria-label="Send"
                  title={finePointer ? "Send (Enter)" : "Send (Ctrl Enter)"}
                >
                  <ArrowUpIcon />
                </InputGroupButton>
              )}
            </div>
          </InputGroupAddon>
        </InputGroup>
      </form>
    </>
  );
}

/** A round icon button in the composer's toolbar; tinted while on. */
function ToolbarToggle({
  trigger,
  icon: Icon,
  pressed,
  title,
  disabled,
  onClick,
}: {
  /** Opens a picker, which leaves it to this button to close it. */
  trigger?: boolean;
  icon: LucideIcon;
  pressed: boolean;
  title: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <InputGroupButton
      size="icon-sm"
      data-picker-trigger={trigger ? "" : undefined}
      aria-haspopup={trigger ? "dialog" : undefined}
      aria-pressed={pressed}
      aria-label={title}
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "size-10 shrink-0 rounded-full text-muted-foreground md:size-8",
        pressed &&
          "bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary",
      )}
    >
      <Icon />
    </InputGroupButton>
  );
}

const SUGGESTIONS: { icon: LucideIcon; text: string }[] = [
  { icon: ClockIcon, text: "What is due this week?" },
  { icon: ListChecksIcon, text: "Add a revision for tomorrow at 9" },
  { icon: FolderTreeIcon, text: "Suggest how to organize my revisions" },
];

/** The assistant's face: a magenta tile with its spark, breathing as it works. */
function AssistantMark({
  busy = false,
  size = "md",
}: {
  busy?: boolean;
  size?: "sm" | "md";
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative grid shrink-0 place-items-center",
        size === "md"
          ? "size-9 rounded-xl bg-assistant text-primary-foreground [&_svg]:size-4.5"
          : "size-7.5 rounded-[0.625rem] bg-hue-soft text-hue [&_svg]:size-4",
      )}
    >
      {busy ? (
        <span className="absolute inset-0 animate-ping rounded-[inherit] bg-assistant/35 [animation-duration:1.8s]" />
      ) : null}
      <SparklesIcon className="relative" />
    </span>
  );
}

function EmptyState({
  ready,
  onPick,
}: {
  ready: boolean | null;
  onPick: (text: string) => void;
}) {
  return (
    <div className="flex min-h-full flex-1 flex-col justify-end gap-7 py-2">
      <div className="flex animate-rise flex-col items-start gap-2">
        <Illustration kind="assistant" className="mb-2 h-20 sm:h-24" />
        <h3 className="text-[2.125rem]/tight font-extrabold tracking-tight text-balance sm:text-[2.5rem]/tight">
          {ready === false ? "Set up your assistant" : "What shall we work on?"}
        </h3>
        <p className="max-w-sm text-[0.9375rem] text-pretty text-muted-foreground">
          {ready === false
            ? "Connect a model and you can ask about, add and tidy your revisions from anywhere."
            : "Ask about your revisions, or say what to remember. Type # to pick tools."}
        </p>
      </div>
      {ready === false ? (
        <div className="flex animate-rise flex-col items-start gap-3 rounded-3xl bg-muted p-5 text-sm [animation-delay:80ms]">
          <StatusPill tone="warning" icon={CircleAlertIcon}>
            No model connected
          </StatusPill>
          <p className="text-muted-foreground">
            Add an API key in AI settings to start chatting.
          </p>
          <Button
            className="h-10 rounded-full px-4"
            render={<Link href="/app/settings/ai" />}
            nativeButton={false}
          >
            <Settings2Icon data-icon="inline-start" />
            Open AI settings
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          <p className="px-1 text-[0.8125rem] font-semibold text-muted-foreground">
            Try asking
          </p>
          <div className="flex flex-wrap gap-2">
            {SUGGESTIONS.map(({ icon: Icon, text }, index) => (
              <button
                key={text}
                type="button"
                onClick={() => onPick(text)}
                style={{ animationDelay: `${80 + index * 60}ms` }}
                className="group/suggestion pressable flex min-h-10 animate-rise items-center gap-2 rounded-full bg-muted py-1.5 pr-4 pl-2 text-left text-sm font-semibold outline-none transition-colors duration-(--motion-fast) hover:bg-foreground/8 focus-visible:ring-3 focus-visible:ring-ring/40"
              >
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-background text-hue">
                  <Icon className="size-3.5" aria-hidden="true" />
                </span>
                <span className="min-w-0">{text}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

type ReplyState = "streaming" | "stopped" | "complete" | "error";

/** Three dots taking turns, for a reply on its way. */
function TypingDots({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("inline-flex items-center gap-1", className)}
    >
      {[0, 160, 320].map((delay) => (
        <span
          key={delay}
          style={{ animationDelay: `${delay}ms` }}
          className="size-1.5 animate-pulse rounded-full bg-assistant [animation-duration:1.1s]"
        />
      ))}
    </span>
  );
}

/** Waiting on the first part of a reply. */
function Thinking() {
  return (
    <Message className="animate-fade">
      <AssistantMark size="sm" />
      <MessageContent className="justify-center">
        <span className="flex h-7 w-fit items-center gap-2 text-sm font-semibold text-muted-foreground">
          Thinking…
          <TypingDots />
        </span>
      </MessageContent>
    </Message>
  );
}

/** Rejects where the clipboard is blocked or missing (an insecure origin). */
async function copyText(text: string) {
  await navigator.clipboard.writeText(text);
}

function CopyReply({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timeout = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timeout);
  }, [copied]);
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        className={cn("max-md:size-10", copied && "text-success")}
        aria-label={copied ? "Copied" : "Copy"}
        title="Copy"
        onClick={() => {
          setFailed(false);
          copyText(text).then(
            () => setCopied(true),
            () => setFailed(true),
          );
        }}
      >
        {copied ? <CheckIcon className="animate-check" /> : <CopyIcon />}
      </Button>
      <output className="sr-only">{copied ? "Copied" : ""}</output>
      <InlineError
        message={
          failed ? "Couldn't copy. Select the text and copy it yourself." : null
        }
        className="text-xs"
      />
    </>
  );
}

function ChatMessage({
  message,
  state,
  error,
  onRetry,
  fresh,
}: {
  message: UIMessage;
  state: ReplyState;
  error?: string;
  onRetry: () => void;
  /** New since the chat appeared: rises in once. */
  fresh: boolean;
}) {
  if (message.role === "user") {
    const text = message.parts
      .filter(isTextUIPart)
      .map((part) => part.text)
      .join("\n");
    const { tools = [], agent = false } = readMetadata(message.metadata);
    const pictures = message.parts.filter(
      (part): part is FileUIPart =>
        part.type === "file" && part.mediaType.startsWith("image/"),
    );
    const tokens = [...tools.map(toolToken), ...(agent ? [AGENT_TOKEN] : [])];
    return (
      <Message align="end" className={cn(fresh && "animate-rise")}>
        <MessageContent className="gap-1.5">
          <SelectionList
            className="max-w-[85%] justify-end self-end"
            items={[
              ...tools.map((id) => ({
                key: id,
                icon: TOOL_ICONS[id],
                label: TOOL_PICKS.find((pick) => pick.id === id)?.label ?? id,
              })),
              ...(agent
                ? [{ key: "agent", icon: BotIcon, label: "Agent mode" }]
                : []),
            ]}
          />
          {pictures.length > 0 ? (
            <div className="flex max-w-[85%] flex-wrap justify-end gap-2 self-end">
              {pictures.map((picture) => (
                <a
                  key={picture.url}
                  href={picture.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="overflow-hidden rounded-[1.375rem] bg-muted outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {/* biome-ignore lint/performance/noImgElement: a private upload, served as is */}
                  <img
                    src={picture.url}
                    alt={picture.filename ?? "Attached image"}
                    // Not the real size: it only gives the browser a ratio to
                    // hold space with; the classes size the loaded image.
                    width={160}
                    height={160}
                    loading="lazy"
                    decoding="async"
                    className="block h-auto max-h-40 w-auto max-w-full object-cover"
                  />
                </a>
              ))}
            </div>
          ) : null}
          {text ? (
            <Bubble align="end" className="max-w-[85%]">
              <BubbleContent className="rounded-[1.375rem] rounded-br-md px-4 py-2.5 text-base/[1.375rem] whitespace-pre-wrap md:text-[0.9375rem]">
                {splitTokens(text, tokens).map((part, index) =>
                  part.token ? (
                    <mark
                      // biome-ignore lint/suspicious/noArrayIndexKey: parts have no identity
                      key={index}
                      className="rounded-md bg-primary-foreground/20 px-1 font-bold text-primary-foreground"
                    >
                      {part.text}
                    </mark>
                  ) : (
                    part.text
                  ),
                )}
              </BubbleContent>
            </Bubble>
          ) : null}
        </MessageContent>
      </Message>
    );
  }

  const streaming = state === "streaming";
  const sources = streaming ? [] : messageSources(message);
  const text = message.parts
    .filter(isTextUIPart)
    .map((part) => part.text)
    .join("\n\n");

  // Text in order; neighbouring tool calls share one trace.
  const blocks: ReactNode[] = [];
  let tools: ToolPart[] = [];
  // The plan as last written; it shows once, above the reply.
  let plan: PlanPart | null = null;
  const flush = () => {
    if (tools.length === 0) return;
    blocks.push(
      <ToolActivity
        key={tools[0].toolCallId}
        parts={tools}
        settled={!streaming}
      />,
    );
    tools = [];
  };
  message.parts.forEach((part, index) => {
    if (isPlanPart(part)) {
      plan = part;
      return;
    }
    if (isQuestionPart(part)) {
      flush();
      blocks.push(<QuestionCard key={part.toolCallId} part={part} />);
      return;
    }
    if (isToolUIPart(part)) {
      tools.push(part);
      return;
    }
    if (isTextUIPart(part) && part.text.trim()) {
      flush();
      blocks.push(
        <ReplyMarkdown
          // biome-ignore lint/suspicious/noArrayIndexKey: message parts only append, so a part keeps its index
          key={`${message.id}-${index}`}
          streaming={streaming}
          sources={sources}
        >
          {part.text}
        </ReplyMarkdown>,
      );
    }
  });
  flush();
  if (streaming && blocks.length === 0 && !plan) return <Thinking />;

  return (
    <Message className={cn(fresh && "animate-fade")}>
      <AssistantMark size="sm" />
      <MessageContent className="gap-3 pt-0.5">
        {plan ? <PlanCard part={plan} settled={!streaming} /> : null}
        {blocks}
        {streaming ? (
          <TypingDots className="h-4 px-0.5" />
        ) : (
          <SourceList sources={sources} />
        )}
        {state === "error" ? (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-3xl bg-muted px-4 py-3 text-sm text-destructive ring-1 ring-destructive/30 ring-inset"
          >
            <CircleAlertIcon
              className="mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            <span className="min-w-0">
              {error ??
                "The reply was interrupted before it finished. Try again."}
            </span>
          </p>
        ) : null}
        {streaming ? null : (
          <MessageFooter className="-ml-1.5 gap-0.5 px-0">
            {state === "error" || state === "stopped" ? (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="max-md:h-10"
                onClick={onRetry}
              >
                <RefreshCcwIcon data-icon="inline-start" />
                Retry
              </Button>
            ) : null}
            {text ? <CopyReply text={text} /> : null}
            {state === "stopped" ? (
              <StatusPill tone="warning" icon={CircleStopIcon} className="ml-1">
                Stopped
              </StatusPill>
            ) : state === "error" ? (
              <StatusPill
                tone="destructive"
                icon={CircleAlertIcon}
                className="ml-1"
              >
                Failed
              </StatusPill>
            ) : null}
          </MessageFooter>
        )}
      </MessageContent>
    </Message>
  );
}

/** Per-chat web search; off and linking to setup until SearXNG is set. */
function WebSearchToggle() {
  const { webSearch } = useAssistant();
  if (webSearch.available === false) {
    return (
      <InputGroupButton
        size="icon-sm"
        aria-label="Set up web search"
        title="Set up web search"
        render={<Link href="/app/settings/ai" />}
        nativeButton={false}
        className="size-10 shrink-0 rounded-full text-muted-foreground/60 md:size-8"
      >
        <GlobeIcon />
      </InputGroupButton>
    );
  }
  return (
    <ToolbarToggle
      icon={GlobeIcon}
      pressed={webSearch.on}
      title={webSearch.on ? "Web search on" : "Web search off"}
      disabled={webSearch.available === null}
      onClick={() => webSearch.setOn(!webSearch.on)}
    />
  );
}

/** The route's JSON `{ message }`, else the stream's own error text. */
function errorText(error: Error) {
  try {
    const body = JSON.parse(error.message) as { message?: unknown };
    if (typeof body.message === "string") return body.message;
  } catch {}
  return error.message || "Something went wrong.";
}

function ChatError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const text = errorText(error);
  const setup = /AI settings/.test(text);
  return (
    <div
      role="alert"
      className="flex animate-rise items-start gap-3 rounded-3xl bg-muted p-4 text-sm ring-1 ring-destructive/30 ring-inset"
    >
      <IconTile
        icon={setup ? Settings2Icon : CircleAlertIcon}
        tone={setup ? "warning" : "destructive"}
        size="sm"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-col gap-0.5">
          <p className="font-bold">
            {setup ? "The assistant isn't set up yet" : "Something went wrong"}
          </p>
          <p className="text-muted-foreground">{text}</p>
        </div>
        {setup ? (
          <Button
            size="sm"
            className="self-start max-md:h-10"
            render={<Link href="/app/settings/ai" />}
            nativeButton={false}
          >
            <Settings2Icon data-icon="inline-start" />
            Open AI settings
          </Button>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="self-start max-md:h-10"
            onClick={onRetry}
          >
            <RefreshCcwIcon data-icon="inline-start" />
            Try again
          </Button>
        )}
      </div>
    </div>
  );
}
