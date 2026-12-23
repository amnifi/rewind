"use client";

import {
  MessageSquareIcon,
  MessageSquareTextIcon,
  Trash2Icon,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  deleteAssistantChat,
  listAssistantChats,
} from "@/app/app/assistant-actions";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { type MenuAction, RowContextMenu } from "@/components/app/row-menu";
import { Illustration } from "@/components/brand/illustrations";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { useRelativeTime } from "@/hooks/use-relative-time";
import type { ChatSummary } from "@/lib/assistant-chats";
import { cn } from "@/lib/utils";
import { useAssistant } from "./assistant-provider";

/**
 * Every saved chat, newest first; picking one opens it. `live` keeps the
 * list current as chats start and replies finish, for the assistant page.
 */
export function ChatHistory({
  onOpened,
  live: follow = false,
}: {
  onOpened: () => void;
  live?: boolean;
}) {
  const { chat, chatId, openChat, reset } = useAssistant();
  const [chats, setChats] = useState<ChatSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [deleting, setDeleting] = useState<ChatSummary | null>(null);
  const settled = chat.status === "ready" || chat.status === "error";
  /** Changes when the list may have: a new chat, or a reply done saving. */
  const version = follow ? `${chatId}:${settled}` : "";

  // biome-ignore lint/correctness/useExhaustiveDependencies: refetch when `version` moves
  useEffect(() => {
    let live = true;
    listAssistantChats()
      .then((list) => {
        if (!live) return;
        setChats(list);
        setFailed(false);
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [version, attempt]);

  async function open(id: string) {
    if (id !== chatId && !(await openChat(id))) {
      toast.error("That chat is gone.");
      setChats((list) => list?.filter((chat) => chat.id !== id) ?? null);
      return;
    }
    onOpened();
  }

  async function remove(id: string) {
    if (!(await deleteAssistantChat(id))) return "Couldn't delete that chat.";
    setChats((list) => list?.filter((chat) => chat.id !== id) ?? null);
    if (id === chatId) reset();
  }

  if (failed && chats === null) {
    return (
      <div
        role="alert"
        className="flex flex-col items-center gap-2 py-8 text-center"
      >
        <p className="text-sm font-bold">Couldn't load your chats</p>
        <p className="max-w-56 text-sm text-balance text-muted-foreground">
          Check your connection and try again.
        </p>
        <Button
          variant="outline"
          className="mt-2 max-md:h-10"
          onClick={() => {
            setFailed(false);
            setAttempt((n) => n + 1);
          }}
        >
          Try again
        </Button>
      </div>
    );
  }
  if (chats === null) {
    return (
      <div className="flex flex-col gap-0.5">
        {[0, 1, 2, 3].map((n) => (
          <Skeleton key={n} className="h-10 w-full rounded-xl md:h-8.5" />
        ))}
      </div>
    );
  }
  if (chats.length === 0) {
    return (
      <div className="flex animate-rise flex-col items-center gap-2 py-8 text-center">
        <Illustration kind="assistant" className="h-20" />
        <p className="text-sm font-bold">No chats yet</p>
        <p className="max-w-56 text-sm text-balance text-muted-foreground">
          Your conversations are saved here, so you can pick one up later.
        </p>
        <Button
          variant="outline"
          className="mt-2 max-md:h-10"
          onClick={() => {
            reset();
            onOpened();
          }}
        >
          New chat
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-1">
      {follow ? null : (
        <h3 className="px-2.5 pb-1 text-xs font-semibold text-muted-foreground">
          Recent chats
        </h3>
      )}
      <ul className="flex flex-col gap-0.5">
        {chats.map((chat) => (
          <ChatRow
            key={chat.id}
            chat={chat}
            current={chat.id === chatId}
            showTime={!follow}
            onOpen={() => open(chat.id)}
            onDelete={() => setDeleting(chat)}
          />
        ))}
      </ul>
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete this chat?"
        description={`“${deleting?.title ?? ""}” and everything in it go for good. This can't be undone.`}
        confirmLabel="Delete chat"
        onConfirm={async () => (deleting ? remove(deleting.id) : undefined)}
      />
    </div>
  );
}

function ChatRow({
  chat,
  current,
  showTime,
  onOpen,
  onDelete,
}: {
  chat: ChatSummary;
  current: boolean;
  /** The sidebar keeps rows to the title, like a Mac source list. */
  showTime: boolean;
  onOpen: () => void;
  onDelete: () => void;
}) {
  const when = useRelativeTime(new Date(chat.updatedAt).toISOString());
  // Right-click or long-press on the row; swipe on touch screens.
  const actions: MenuAction[] = [
    { label: "Open", icon: <MessageSquareTextIcon />, run: onOpen },
    {
      label: "Delete chat",
      icon: <Trash2Icon />,
      destructive: true,
      run: onDelete,
    },
  ];
  return (
    <RowContextMenu
      actions={actions}
      swipe={{
        trailing: [
          {
            label: "Delete",
            icon: <Trash2Icon />,
            run: onDelete,
            tone: "destructive",
          },
        ],
      }}
      render={<li />}
      className={cn(
        "group/row relative flex items-center rounded-xl transition-colors duration-(--motion-fast) hover:bg-foreground/6 in-data-popup-open:bg-foreground/6",
        current && "bg-foreground/8 hover:bg-foreground/8",
      )}
    >
      {/* Sidebar row: h-8.5 on desktop, a 40px touch target on phones. */}
      <button
        type="button"
        onClick={onOpen}
        aria-current={current ? "true" : undefined}
        title={chat.title}
        className="pressable flex h-10 min-w-0 flex-1 items-center gap-2.5 rounded-xl px-2.5 text-left text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/40 md:h-8.5 md:group-hover/row:pr-9"
      >
        <MessageSquareIcon
          aria-hidden="true"
          className={cn(
            "size-4 shrink-0",
            current ? "text-foreground" : "text-muted-foreground",
          )}
        />
        <span
          className={cn(
            "min-w-0 flex-1 truncate",
            current ? "font-semibold" : "font-medium",
          )}
        >
          {chat.title}
        </span>
        {showTime ? (
          <span className="num shrink-0 text-xs text-muted-foreground md:group-hover/row:invisible md:group-focus-within/row:invisible">
            {when ?? ""}
          </span>
        ) : null}
      </button>
      <button
        type="button"
        onClick={onDelete}
        aria-label={`Delete chat "${chat.title}"`}
        title="Delete chat"
        className="mr-1 flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-background hover:text-destructive focus-visible:ring-3 focus-visible:ring-ring/40 md:absolute md:top-1/2 md:right-0 md:size-7 md:-translate-y-1/2 md:opacity-0 md:group-hover/row:opacity-100 md:focus-visible:opacity-100"
      >
        <Trash2Icon className="size-3.5" />
      </button>
    </RowContextMenu>
  );
}
