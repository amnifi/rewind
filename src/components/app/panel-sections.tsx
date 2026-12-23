"use client";

import { SquarePenIcon } from "lucide-react";
import { useAssistant } from "@/components/assistant/assistant-provider";
import { ChatHistory } from "@/components/assistant/chat-history";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** A labelled block of the library panel. */
export function PanelGroup({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      aria-label={label}
      className={cn("flex flex-col gap-0.5 px-1 py-2", className)}
    >
      <h3 className="px-2.5 pb-1 text-[0.6875rem] font-extrabold tracking-wide text-muted-foreground uppercase">
        {label}
      </h3>
      {children}
    </section>
  );
}

/** Assistant: start over, or pick up a saved chat. */
export function AssistantHistoryPanel() {
  const { chat, reset } = useAssistant();
  const focusComposer = () =>
    document
      .querySelector<HTMLTextAreaElement>("[data-assistant-chat] textarea")
      ?.focus();
  return (
    <div className="flex flex-col gap-2 px-1 py-2">
      <Button
        className="mx-1.5"
        disabled={chat.messages.length === 0}
        onClick={() => {
          reset();
          focusComposer();
        }}
      >
        <SquarePenIcon data-icon="inline-start" />
        New chat
      </Button>
      <PanelGroup label="Recent chats" className="px-0">
        <ChatHistory live onOpened={focusComposer} />
      </PanelGroup>
    </div>
  );
}
