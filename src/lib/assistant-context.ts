import { z } from "zod";

/**
 * What the assistant sees of the page with each message: where the user is,
 * their time zone and how they read times. Built in the browser, checked
 * here on the server.
 */

export const assistantContextSchema = z.object({
  /** The app route the user is on, e.g. `/app/reminders`. */
  path: z.string().max(500),
  /** The browser's IANA time zone, e.g. `Asia/Kolkata`. */
  timeZone: z.string().max(100).optional(),
  /** Whether the user reads times as 5:30 pm rather than 17:30. */
  hour12: z.boolean().optional(),
});

export type AssistantContext = z.infer<typeof assistantContextSchema>;

/** `zone` if the runtime knows it, else UTC. */
export function validTimeZone(zone: string | undefined) {
  if (!zone) return "UTC";
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return zone;
  } catch {
    return "UTC";
  }
}

/** "Sunday, 25 October 2026 at 23:40 (Asia/Kolkata, GMT+05:30)". */
export function describeNow(
  timeZone: string,
  hour12 = false,
  now = new Date(),
) {
  const local = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    dateStyle: "full",
    timeStyle: "short",
    hourCycle: hour12 ? "h12" : "h23",
  }).format(now);
  const offset =
    new Intl.DateTimeFormat("en", { timeZone, timeZoneName: "longOffset" })
      .formatToParts(now)
      .find((part) => part.type === "timeZoneName")?.value ?? "GMT";
  return `${local} (${timeZone}, ${offset === "GMT" ? "GMT+00:00" : offset})`;
}

/** The context as plain text for the model's instructions. */
export function describeContext(context: AssistantContext): string {
  const lines = [
    `The user is on ${context.path}.`,
    `It is now ${describeNow(validTimeZone(context.timeZone), context.hour12)} for the user. Read dates and times the user gives ("tomorrow 5pm") in this time zone.`,
    context.hour12
      ? "Write times in 12-hour form (5:30 pm), as the user has chosen."
      : "Write times in 24-hour form (17:30), as the user has chosen.",
  ];
  return lines.join("\n");
}
