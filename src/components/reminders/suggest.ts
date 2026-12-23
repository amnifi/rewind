"use client";

import { createReminder } from "@/app/app/reminders/actions";
import { toast } from "@/components/ui/toast";
import type { Repeat } from "@/lib/reminder-repeat";
import { offerPush } from "./ensure-push";
import { browserTimeZone, parseReminder } from "./parse";

/** Open to-dos (`- [ ] …`) in a note's Markdown that name a time. */
export function datedTodos(markdown: string, now = new Date()) {
  const found: { title: string; dueAt: Date; repeat: Repeat | null }[] = [];
  for (const line of markdown.split("\n")) {
    const todo = line.match(/^\s*[-*+]\s+\[ \]\s+(.+)$/);
    if (!todo) continue;
    const { title, dueAt, repeat } = parseReminder(todo[1], now);
    if (dueAt && dueAt > now) found.push({ title, dueAt, repeat });
  }
  return found;
}

/**
 * After "Tidy up": if any to-do names a time ("call the bank tomorrow"),
 * offer to make reminders of them. Nothing is created without the tap.
 */
export function offerReminders(
  markdown: string,
  noteId: string | null = null,
  noteTitle: string | null = null,
) {
  const todos = datedTodos(markdown);
  if (todos.length === 0) return;
  toast.info(
    todos.length === 1
      ? `“${todos[0].title}” has a date`
      : `${todos.length} to-dos have dates`,
    {
      description: "Add them to Revise with a notification?",
      action: {
        label: todos.length === 1 ? "Add revision" : "Add revisions",
        onClick: async () => {
          try {
            for (const todo of todos) {
              await createReminder({
                title: todo.title,
                dueAt: todo.dueAt.toISOString(),
                remind: true,
                noteId,
                noteTitle,
                repeat: todo.repeat,
                timeZone: browserTimeZone(),
              });
            }
          } catch (error) {
            toast.failed("Couldn't add revisions", error);
            return;
          }
          toast.success(
            todos.length === 1
              ? "Revision added"
              : `${todos.length} revisions added`,
          );
          void offerPush();
        },
      },
    },
  );
}
