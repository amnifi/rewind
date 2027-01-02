"use client";

import { type UseChatHelpers, useChat } from "@ai-sdk/react";
import {
  DefaultChatTransport,
  getToolName,
  isToolUIPart,
  lastAssistantMessageIsCompleteWithApprovalResponses,
  lastAssistantMessageIsCompleteWithToolCalls,
  type UIMessage,
} from "ai";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { loadAssistantChat } from "@/app/app/assistant-actions";
import { refreshCategories } from "@/components/categories/category-store";
import { offerPush } from "@/components/reminders/ensure-push";
import { currentHour12 } from "@/components/use-date-format";
import { useUnsavedWarning } from "@/hooks/use-unsaved-warning";
import { type AiProvider, parseAiProvider } from "@/lib/ai-settings";
import { questionsStopped } from "@/lib/assistant-ask-tool";
import type { AssistantContext as PageContext } from "@/lib/assistant-context";
import type { ToolPickId } from "@/lib/assistant-picks";
import { WORKSPACE_WRITE_TOOLS } from "@/lib/assistant-tool-names";
import { DEVICE_KEYS } from "@/lib/device-data";

/** Web search for this chat: whether it can run, and whether it is on. */
export type WebSearchState = {
  /** null until the panel has asked the server. */
  available: boolean | null;
  on: boolean;
  setOn: (on: boolean) => void;
};

/** The full-page assistant; the launcher and window step aside there. */
export const ASSISTANT_PATH = "/app/assistant";

/** A text model picked in the panel; null uses the one from settings. */
export type ModelChoice = {
  label?: string;
  provider: AiProvider;
  model: string;
} | null;

/** An image pasted, dropped or picked into the composer. */
export type DraftImage = {
  id: string;
  name: string;
  mediaType: string;
  /** A local object URL, shown while it uploads. */
  preview: string;
  /** Where it's stored, once uploaded. */
  url?: string;
  state: "uploading" | "done" | "error";
  error?: string;
};

/**
 * The unsent message: its text and the tools and images going with it.
 * Kept here so it survives the window giving way to the page and back.
 */
export type AssistantDraft = {
  input: string;
  setInput: React.Dispatch<React.SetStateAction<string>>;
  tools: ToolPickId[];
  setTools: React.Dispatch<React.SetStateAction<ToolPickId[]>>;
  images: DraftImage[];
  setImages: React.Dispatch<React.SetStateAction<DraftImage[]>>;
};

type AssistantState = {
  open: boolean;
  /** On the assistant page, where the chat is always showing. */
  onPage: boolean;
  setOpen: (open: boolean | ((open: boolean) => boolean)) => void;
  chat: UseChatHelpers<UIMessage>;
  webSearch: WebSearchState;
  draft: AssistantDraft;
  model: ModelChoice;
  setModel: (model: ModelChoice) => void;
  /** Whether a text model is set up; null until known. */
  ready: boolean | null;
  /** Clears the chat. */
  reset: () => void;
  /** The saved chat on screen; null until the first message. */
  chatId: string | null;
  /** Opens a saved chat; false when it is gone. */
  openChat: (id: string) => Promise<boolean>;
};

const AssistantContext = createContext<AssistantState | null>(null);

export function useAssistant() {
  const context = useContext(AssistantContext);
  if (!context) {
    throw new Error("useAssistant must be used within AssistantProvider");
  }
  return context;
}

/** The chat last open in this browser, reopened with the panel. */
const LAST_CHAT_KEY = DEVICE_KEYS.lastChat;

function rememberChat(id: string | null) {
  try {
    if (id) localStorage.setItem(LAST_CHAT_KEY, id);
    else localStorage.removeItem(LAST_CHAT_KEY);
  } catch {}
}

function lastChat() {
  try {
    return localStorage.getItem(LAST_CHAT_KEY);
  } catch {
    return null;
  }
}

/** The model last picked in this browser; kept across chats. */
const MODEL_KEY = DEVICE_KEYS.assistantModel;

function savedModel(): ModelChoice {
  try {
    const value = JSON.parse(localStorage.getItem(MODEL_KEY) ?? "null") as {
      provider?: unknown;
      model?: unknown;
    } | null;
    return value &&
      parseAiProvider(value.provider) &&
      typeof value.model === "string" &&
      value.model
      ? {
          provider: value.provider as AiProvider,
          model: value.model,
        }
      : null;
  } catch {
    return null;
  }
}

/**
 * Holds the assistant chat for the whole app shell, so it survives moving
 * between pages. Binds
 * ⌘J / Ctrl+J.
 */
export function AssistantProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState<boolean | null>(null);
  const [searchAvailable, setSearchAvailable] = useState<boolean | null>(null);
  /** The chat's own choice; null follows the setting (on when set up). */
  const [searchChoice, setSearchChoice] = useState<boolean | null>(null);
  const searchOn =
    (searchChoice ?? searchAvailable ?? false) && !!searchAvailable;
  const searchRef = useRef({ on: searchOn, choice: searchChoice });
  useEffect(() => {
    searchRef.current = { on: searchOn, choice: searchChoice };
  }, [searchOn, searchChoice]);
  const [chatId, setChatId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [tools, setTools] = useState<ToolPickId[]>([]);
  const [images, setImages] = useState<DraftImage[]>([]);
  // Warns before a reload or tab close loses an unsent message or images.
  useUnsavedWarning(input.trim().length > 0 || images.length > 0);
  const draft = useMemo<AssistantDraft>(
    () => ({
      input,
      setInput,
      tools,
      setTools,
      images,
      setImages,
    }),
    [input, tools, images],
  );
  const [model, setModelState] = useState<ModelChoice>(null);
  const modelRef = useRef<ModelChoice>(null);
  useEffect(() => {
    const saved = savedModel();
    modelRef.current = saved;
    setModelState(saved);
  }, []);
  const setModel = useCallback((next: ModelChoice) => {
    modelRef.current = next;
    setModelState(next);
    try {
      if (next)
        localStorage.setItem(
          MODEL_KEY,
          JSON.stringify({ provider: next.provider, model: next.model }),
        );
      else localStorage.removeItem(MODEL_KEY);
    } catch {}
  }, []);
  const chatIdRef = useRef<string | null>(null);
  const pathname = usePathname();
  const onPage = pathname === ASSISTANT_PATH;
  /** The chat is on screen: the panel is open or this is its page. */
  const showing = open || onPage;
  // The page takes over from the window; leaving it doesn't pop it back up.
  if (onPage && open) setOpen(false);

  // What the panel can offer, asked each time it shows so a change in AI
  // settings shows up without a reload.
  useEffect(() => {
    if (!showing) return;
    let live = true;
    fetch("/api/ai/status", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then(
        (
          body: {
            text?: boolean;
            webSearch?: boolean;
            providers?: { provider: AiProvider; label: string }[];
          } | null,
        ) => {
          if (!live || !body) return;
          const current = modelRef.current;
          if (current && body.providers) {
            const selected = body.providers.find(
              (p) => p.provider === current.provider,
            );
            if (!selected) setModel(null);
            else if (selected.label !== current.label)
              setModel({ ...current, label: selected.label });
          }
          setReady(!!body.text);
          setSearchAvailable(!!body.webSearch);
        },
      )
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [showing, setModel]);
  const router = useRouter();
  /** Workspace tool calls whose result the page already caught up with. */
  const synced = useRef(new Set<string>());
  const pathRef = useRef(pathname);
  useEffect(() => {
    pathRef.current = pathname;
  }, [pathname]);
  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/ai/chat",
        prepareSendMessagesRequest: ({ messages }) => {
          const context: PageContext = {
            path: pathRef.current,
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            hour12: currentHour12(),
          };
          // A chat gets its id, and is saved, from its first message.
          if (!chatIdRef.current) {
            const id = crypto.randomUUID();
            chatIdRef.current = id;
            setChatId(id);
            rememberChat(id);
          }
          return {
            body: {
              messages,
              context,
              chatId: chatIdRef.current,
              webSearch: searchRef.current.on,
              webSearchChoice: searchRef.current.choice,
              model: modelRef.current,
            },
          };
        },
      }),
    [],
  );

  const chatRef = useRef<UseChatHelpers<UIMessage> | null>(null);
  // A fixed id: a random one would be drawn while prerendering the shell.
  const chat = useChat({
    id: "assistant",
    transport,
    // Deletes wait for an OK; the answer then goes back to the model on
    // its own. Questions the user stopped end the turn instead.
    sendAutomaticallyWhen: (options) =>
      !questionsStopped(options.messages.at(-1)) &&
      (lastAssistantMessageIsCompleteWithToolCalls(options) ||
        lastAssistantMessageIsCompleteWithApprovalResponses(options)),
    // Created, changed or deleted something: refresh the lists.
    onFinish: ({ message }) => {
      let changed = false;
      for (const part of message.parts) {
        if (!isToolUIPart(part) || part.state !== "output-available") continue;
        const name = getToolName(part);
        if (!WORKSPACE_WRITE_TOOLS.includes(name)) continue;
        if (synced.current.has(part.toolCallId)) continue;
        synced.current.add(part.toolCallId);
        type Touched = { id?: string; notifies?: boolean };
        const output = part.output as (Touched & { items?: Touched[] }) | null;
        // Bulk tools list what they touched; older chats saved one item.
        const touched = output?.items ?? (output?.id ? [output] : []);
        if (!touched.length) continue;
        // A reminder that will notify: offer push for this device, as the
        // Reminders page does after saving one.
        if (touched.some((item) => item.notifies)) void offerPush();
        changed = true;
      }
      if (changed) refreshCategories();
      if (changed) router.refresh();
    },
  });
  useEffect(() => {
    chatRef.current = chat;
  });

  const reset = useCallback(() => {
    const current = chatRef.current;
    void current?.stop();
    current?.clearError();
    chatRef.current?.setMessages([]);
    setSearchChoice(null);
    chatIdRef.current = null;
    setChatId(null);
    rememberChat(null);
  }, []);

  const openChat = useCallback(async (id: string) => {
    const saved = await loadAssistantChat(id);
    if (!saved) {
      if (chatIdRef.current === null) rememberChat(null);
      return false;
    }
    const current = chatRef.current;
    void current?.stop();
    current?.clearError();
    chatRef.current?.setMessages(saved.messages);
    setSearchChoice(saved.webSearch);
    chatIdRef.current = saved.id;
    setChatId(saved.id);
    rememberChat(saved.id);
    return true;
  }, []);

  // The first time the chat shows, pick up the one left open last time.
  const restored = useRef(false);
  useEffect(() => {
    if (!showing || restored.current) return;
    restored.current = true;
    const id = lastChat();
    if (id && !chatIdRef.current && !chatRef.current?.messages.length) {
      void openChat(id);
    }
  }, [showing, openChat]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (
        event.key?.toLowerCase() === "j" &&
        (event.metaKey || event.ctrlKey)
      ) {
        event.preventDefault();
        // The page already shows the chat; the shortcut goes to its field.
        if (pathRef.current === ASSISTANT_PATH) {
          document
            .querySelector<HTMLTextAreaElement>(
              "[data-assistant-chat] textarea",
            )
            ?.focus();
          return;
        }
        setOpen((value) => !value);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const webSearch = useMemo<WebSearchState>(
    () => ({
      available: searchAvailable,
      on: searchOn,
      setOn: setSearchChoice,
    }),
    [searchAvailable, searchOn],
  );

  const value = useMemo(
    () => ({
      open,
      onPage,
      setOpen,
      chat,
      webSearch,
      draft,
      model,
      setModel,
      ready,
      reset,
      chatId,
      openChat,
    }),
    [
      open,
      onPage,
      chat,
      webSearch,
      draft,
      model,
      setModel,
      ready,
      reset,
      chatId,
      openChat,
    ],
  );

  return <AssistantContext value={value}>{children}</AssistantContext>;
}
