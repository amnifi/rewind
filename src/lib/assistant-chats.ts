import type { UIMessage } from "ai";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { assistantChat } from "@/db/schema";
import { ASK_TOOL } from "@/lib/assistant-tool-names";

/** Server-only: each user's saved assistant chats. */

const LIST_LIMIT = 100;
const TITLE_MAX = 80;

export type ChatSummary = { id: string; title: string; updatedAt: Date };

export type SavedChat = {
  id: string;
  title: string;
  messages: UIMessage[];
  webSearch: boolean | null;
};

/** The first thing the user asked, on one line. */
function titleFrom(messages: UIMessage[]): string {
  const first = messages.find((message) => message.role === "user");
  const text = (first?.parts ?? [])
    .flatMap((part) => (part.type === "text" ? [part.text] : []))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return "New chat";
  return text.length > TITLE_MAX ? `${text.slice(0, TITLE_MAX - 1)}…` : text;
}

/** Creates or updates a chat; never touches a chat another user owns. */
export async function saveChat(
  userId: string,
  id: string,
  messages: UIMessage[],
  options: { webSearch: boolean | null },
) {
  const values = { messages, ...options };
  await db
    .insert(assistantChat)
    .values({ id, userId, title: titleFrom(messages), ...values })
    .onConflictDoUpdate({
      target: assistantChat.id,
      set: values,
      setWhere: eq(assistantChat.userId, userId),
    });
}

export async function listChats(userId: string): Promise<ChatSummary[]> {
  return db
    .select({
      id: assistantChat.id,
      title: assistantChat.title,
      updatedAt: assistantChat.updatedAt,
    })
    .from(assistantChat)
    .where(eq(assistantChat.userId, userId))
    .orderBy(desc(assistantChat.updatedAt))
    .limit(LIST_LIMIT);
}

export async function getChat(
  userId: string,
  id: string,
): Promise<SavedChat | null> {
  const [row] = await db
    .select()
    .from(assistantChat)
    .where(and(eq(assistantChat.id, id), eq(assistantChat.userId, userId)))
    .limit(1);
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    messages: Array.isArray(row.messages) ? (row.messages as UIMessage[]) : [],
    webSearch: row.webSearch,
  };
}

/**
 * Marks the last reply's open questions as stopped, as the panel shows them
 * after Stop. Nothing goes to the model then, so the chat isn't saved by a
 * reply and would bring the questions back when it's opened again.
 */
export async function stopChatQuestions(
  userId: string,
  id: string,
  toolCallIds: string[],
) {
  const chat = await getChat(userId, id);
  const last = chat?.messages.at(-1);
  if (!chat || last?.role !== "assistant") return;
  let changed = false;
  const parts = last.parts.map((part) => {
    if (
      part.type !== `tool-${ASK_TOOL}` ||
      !("toolCallId" in part) ||
      !toolCallIds.includes(part.toolCallId) ||
      part.state !== "input-available"
    ) {
      return part;
    }
    changed = true;
    return { ...part, state: "output-available", output: { stopped: true } };
  }) as UIMessage["parts"];
  if (!changed) return;
  await db
    .update(assistantChat)
    .set({ messages: [...chat.messages.slice(0, -1), { ...last, parts }] })
    .where(and(eq(assistantChat.id, id), eq(assistantChat.userId, userId)));
}

export async function deleteChat(userId: string, id: string) {
  await db
    .delete(assistantChat)
    .where(and(eq(assistantChat.id, id), eq(assistantChat.userId, userId)));
}
