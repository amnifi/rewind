import {
  convertToModelMessages,
  createIdGenerator,
  createUIMessageStreamResponse,
  isStepCount,
  safeValidateUIMessages,
  streamText,
  toUIMessageStream,
} from "ai";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getEffectiveAiSettings, getUserWebSearch } from "@/lib/ai";
import { languageModel } from "@/lib/ai-model";
import { type AiProvider, parseAiProvider } from "@/lib/ai-settings";
import { chatChoice, resolveTarget } from "@/lib/ai-target";
import { askTools } from "@/lib/assistant-ask-tool";
import { backupTools } from "@/lib/assistant-backup-tools";
import { categoryTools } from "@/lib/assistant-category-tools";
import { saveChat } from "@/lib/assistant-chats";
import {
  assistantContextSchema,
  describeContext,
  validTimeZone,
} from "@/lib/assistant-context";
import { cycleTools } from "@/lib/assistant-cycle-tools";
import { withImages } from "@/lib/assistant-files";
import {
  messageMetadataSchema,
  readMetadata,
  TOOL_PICKS,
} from "@/lib/assistant-picks";
import { ASSISTANT_INSTRUCTIONS } from "@/lib/assistant-prompt";
import { reminderTools } from "@/lib/assistant-reminder-tools";
import {
  ASK_TOOL,
  CONFIRMED_TOOLS,
  PLAN_TOOL,
} from "@/lib/assistant-tool-names";
import { planTools, webTools } from "@/lib/assistant-web-tools";
import { auth } from "@/lib/auth";
import { knownLinks } from "@/lib/known-links";
import { secretboxConfigured } from "@/lib/secretbox";
import { getActiveSpace } from "@/lib/space";
import { overUsageLimit } from "@/lib/usage-limit";

// Room for an agent-mode answer, which can take many tool steps.
export const maxDuration = 300;

const MAX_MESSAGES = 200;
/** Tool round trips per answer before the model has to reply. */
const MAX_STEPS = 12;
/** The same for a message in agent mode (`@agent`). */
const AGENT_STEPS = 40;
/** Kept on even when the user picks tools. */
const ALWAYS_ON = [PLAN_TOOL, ASK_TOOL];

const bodySchema = z.object({
  messages: z.array(z.unknown()).min(1).max(MAX_MESSAGES),
  context: assistantContextSchema.nullable().optional(),
  /** Saved under this id; the browser picks it when the chat starts. */
  chatId: z.string().uuid(),
  /** The chat's web search toggle, and whether the user chose it. */
  webSearch: z.boolean().optional(),
  webSearchChoice: z.boolean().nullable().optional(),
  /** A model picked in the panel; none uses the text model from settings. */
  model: z
    .object({
      provider: z.custom<AiProvider>(
        (value) => parseAiProvider(value) !== null,
      ),
      model: z.string().trim().min(1).max(200),
    })
    .nullable()
    .optional(),
});

function error(message: string, status: number) {
  return NextResponse.json({ message }, { status });
}

/** One assistant turn: streams the answer and any tool calls it makes. */
export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return error("Not signed in", 401);
  // Keys belong to their owner: viewing as someone can't spend theirs.
  if (session.session.impersonatedBy) {
    return error(
      "The assistant isn't available while viewing as someone.",
      403,
    );
  }
  if (!secretboxConfigured()) {
    return error("AI isn't available on this server yet.", 503);
  }

  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return error("Bad request", 400);
  const messages = await safeValidateUIMessages({
    messages: body.data.messages,
    metadataSchema: messageMetadataSchema,
  });
  if (!messages.success) return error("Bad request", 400);

  const picked = body.data.model;
  const resolved = await getEffectiveAiSettings(session.user.id);
  const choice = chatChoice(resolved, messages.data, picked);
  const target = await resolveTarget(resolved, choice);
  if (!target) {
    return error(
      choice === resolved.settings.models.vision
        ? "Check the vision model and its API key in AI settings."
        : picked
          ? "That model isn't available any more. Pick another model, or check AI settings."
          : "Check the text model and its API key in AI settings.",
      409,
    );
  }

  const over = await overUsageLimit(session.user.id, "assistant");
  if (over) return error(over, 429);

  // Tools the user picked with # for this message: only those (and the
  // basic lookups) are offered, and picking web search turns it on.
  const latest = messages.data.findLast((message) => message.role === "user");
  const latestPicks = readMetadata(latest?.metadata);
  const picks = TOOL_PICKS.filter((pick) =>
    latestPicks.tools?.includes(pick.id),
  );
  const wantsWeb =
    body.data.webSearch || picks.some((pick) => pick.id === "web");
  // Agent mode turns every tool on, whatever else was picked; a #web pick
  // still turns web search on above.
  const agent = latestPicks.agent === true;
  const pickedTools = agent ? [] : picks;

  const [space, search, modelMessages] = await Promise.all([
    getActiveSpace(),
    wantsWeb ? getUserWebSearch(session.user.id) : null,
    withImages(session.user.id, messages.data).then((all) =>
      convertToModelMessages(all),
    ),
  ]);
  const links = knownLinks(messages.data);
  const context = body.data.context ?? { path: "/app" };
  const tools = {
    ...planTools(),
    ...askTools(),
    ...categoryTools(session.user.id),
    ...backupTools(session.user.id),
    ...cycleTools(session.user.id),
    ...reminderTools(
      session.user.id,
      space,
      validTimeZone(context.timeZone),
      context.hour12,
    ),
    ...(search ? webTools(search, links) : {}),
  };
  type ToolName = keyof typeof tools;
  const activeTools = pickedTools.length
    ? [
        ...new Set([
          ...ALWAYS_ON,
          ...pickedTools.flatMap((pick) => pick.tools),
        ]),
      ].filter((name): name is ToolName => name in tools)
    : undefined;
  const pickedNote = agent
    ? "\n\nThis message is in agent mode (@agent): see it through to the end."
    : pickedTools.length
      ? `\n\nFor this message the user picked these tools: ${pickedTools.map((pick) => `#${pick.id} (${pick.label})`).join(", ")}. Use them to do what they ask.`
      : "";

  const result = streamText({
    model: languageModel(target),
    instructions: `${ASSISTANT_INSTRUCTIONS}\n\n# Current context\n\n${describeContext(context)}\n\nWeb search is ${search ? "on" : "off"} for this chat.${pickedNote}`,
    messages: modelMessages,
    tools,
    activeTools,
    // Deletes and backup restores wait for the user's OK in the panel.
    toolApproval: {
      ...Object.fromEntries(
        CONFIRMED_TOOLS.map((name) => [name, "user-approval" as const]),
      ),
      // An address the assistant made up itself could send out what it knows
      // of the user the moment it's opened.
      read_page: ({ url }: { url: string }) =>
        links.has(url)
          ? ("not-applicable" as const)
          : ("user-approval" as const),
    },
    stopWhen: isStepCount(agent ? AGENT_STEPS : MAX_STEPS),
    abortSignal: request.signal,
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      originalMessages: messages.data,
      generateMessageId: createIdGenerator({ prefix: "msg", size: 16 }),
      // Saved after every reply, including one stopped part-way.
      onEnd: async ({ messages: all }) => {
        try {
          await saveChat(session.user.id, body.data.chatId, all, {
            webSearch: body.data.webSearchChoice ?? null,
          });
        } catch (cause) {
          console.error("saving assistant chat failed", cause);
        }
      },
      // The user's own provider and key: its message helps them fix it.
      // Also names what went wrong with a tool call, e.g. input the model
      // got wrong, which the panel shows on that call.
      onError: (cause) => {
        console.error("assistant stream error", cause);
        if (cause instanceof Error && cause.message) return cause.message;
        if (typeof cause === "string" && cause) return cause;
        const message =
          cause && typeof cause === "object" && "message" in cause
            ? cause.message
            : null;
        return typeof message === "string" && message
          ? message
          : "The assistant hit an error.";
      },
    }),
  });
}
