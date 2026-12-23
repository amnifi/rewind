"use client";

import { AssistantChat } from "./assistant-panel";

/**
 * The assistant as a page: the same chat as the window, filling the space
 * beside the side panel, which lists New chat and recent chats. On phones it
 * sits between the header and the tab bar, its composer pinned above them.
 */
export function AssistantPage() {
  return (
    // md:-mb-10 cancels the workspace column's md:pb-10, as the notes panes do.
    <div className="fixed inset-x-0 top-(--header-height) bottom-[calc(--spacing(21)+max(--spacing(3),env(safe-area-inset-bottom)))] flex min-h-0 md:static md:-mb-10 md:h-svh">
      <section
        aria-label="Chat"
        className="flex min-w-0 flex-1 flex-col bg-background"
      >
        <h1 className="sr-only">Assistant</h1>
        <AssistantChat page />
      </section>
    </div>
  );
}
