import { tool } from "ai";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { member, organization, session, user } from "@/db/schema";
import { getUserWebSearch } from "@/lib/ai";
import { backupTools } from "@/lib/assistant-backup-tools";
import { categoryTools } from "@/lib/assistant-category-tools";
import { validTimeZone } from "@/lib/assistant-context";
import { cycleTools } from "@/lib/assistant-cycle-tools";
import { reminderTools } from "@/lib/assistant-reminder-tools";
import {
  CONFIRMED_TOOLS,
  WORKSPACE_WRITE_TOOLS,
} from "@/lib/assistant-tool-names";
import { webTools } from "@/lib/assistant-web-tools";
import { listTeams, type Space } from "@/lib/space";
import { resolveTimeZone } from "@/lib/time-zone";
import { overUsageLimit } from "@/lib/usage-limit";
import { workspaceAccessError } from "@/lib/user-verification";
import type { WebSearchTarget } from "@/lib/web-search";

/**
 * Server-only: the assistant's workspace tools for callers outside the app
 * (MCP clients and Agent Auth agents). They run the very same tools, so the
 * access rules stay the ones the app and the assistant use.
 *
 * Left out on purpose: ask_user and update_plan, which only work in the
 * assistant panel.
 */

type Context = {
  userId: string;
  space: Space;
  timeZone: string;
  search: WebSearchTarget | null;
};

function spaceTools(userId: string) {
  return {
    list_spaces: tool({
      description:
        "List the spaces the user can work in: Personal and each team they belong to, with their role. Pass a space's id as `space` to the other tools.",
      inputSchema: z.object({}),
      execute: async () => {
        const teams = await listTeams(userId);
        return [
          { id: PERSONAL, name: "Personal", role: "owner" },
          ...teams.map((team) => ({
            id: team.id,
            name: team.name,
            role: team.role,
          })),
        ];
      },
    }),

    whoami: tool({
      description:
        "Return the signed-in user, the space tools use when none is passed, and the time zone reminders are read in.",
      inputSchema: z.object({}),
      execute: async () => {
        const [me] = await db
          .select({
            id: user.id,
            name: user.name,
            email: user.email,
            timeZone: user.timeZone,
          })
          .from(user)
          .where(eq(user.id, userId));
        const space = await defaultSpace(userId);
        return {
          id: me.id,
          name: me.name,
          email: me.email,
          defaultSpace: space ?? { id: PERSONAL, name: "Personal" },
          timeZone: resolveTimeZone(me.timeZone),
          now: new Date().toISOString(),
        };
      },
    }),
  };
}

function toolsFor({ userId, space, timeZone, search }: Context) {
  return {
    ...spaceTools(userId),
    ...categoryTools(userId),
    ...backupTools(userId),
    ...cycleTools(userId),
    ...reminderTools(userId, space, timeZone),
    ...(search ? webTools(search) : {}),
  };
}

const PERSONAL = "personal";

/** Fields every external tool call may add on top of the tool's own input. */
const callFields = {
  space: z
    .string()
    .min(1)
    .max(100)
    .optional()
    .describe(
      `Space to work in: "${PERSONAL}" or a team id from list_spaces. Defaults to the space last open in the app.`,
    ),
};
const reminderFields = {
  ...callFields,
  timeZone: z
    .string()
    .max(64)
    .optional()
    .describe(
      'IANA time zone the reminder times are read and shown in, e.g. "Europe/Berlin". Defaults to the user\'s saved zone, else UTC.',
    ),
};

const REMINDER_TOOLS = new Set(
  Object.keys(reminderTools("", null, "UTC")).filter((name) =>
    name.includes("reminder"),
  ),
);
const WEB_TOOLS = new Set(
  Object.keys(
    webTools({ baseUrl: "", trust: "public", auth: { type: "none" } }),
  ),
);
const SPACELESS = new Set([
  "list_spaces",
  "whoami",
  ...Object.keys(backupTools("")),
  // Cycle data is the user's alone, whichever space is open.
  ...Object.keys(cycleTools("")),
]);

export type WorkspaceToolInfo = {
  name: string;
  description: string;
  /** The tool's input plus `space` (and `timeZone` for reminders). */
  inputSchema: z.ZodObject;
  /** Changes something (needs write access). */
  write: boolean;
  /** Trashes or deletes: confirmed by the user in the app. */
  destructive: boolean;
  /** Needs web search set up in AI settings. */
  web: boolean;
};

/** Every external tool, described once from a throwaway tool set. */
export const WORKSPACE_TOOLS: readonly WorkspaceToolInfo[] = Object.entries(
  toolsFor({
    userId: "",
    space: null,
    timeZone: "UTC",
    search: { baseUrl: "", trust: "public", auth: { type: "none" } },
  }),
).map(([name, definition]) => {
  const schema = definition.inputSchema as z.ZodObject;
  return {
    name,
    description:
      typeof definition.description === "string"
        ? definition.description
        : name,
    inputSchema: SPACELESS.has(name)
      ? schema
      : schema.extend(REMINDER_TOOLS.has(name) ? reminderFields : callFields),
    write: WORKSPACE_WRITE_TOOLS.includes(name),
    destructive: (CONFIRMED_TOOLS as readonly string[]).includes(name),
    web: WEB_TOOLS.has(name),
  };
});

const byName = new Map(WORKSPACE_TOOLS.map((info) => [info.name, info]));

export function workspaceTool(name: string) {
  return byName.get(name) ?? null;
}

/** The space of the user's most recently used app session, if still a member. */
async function defaultSpace(userId: string): Promise<Space> {
  const [latest] = await db
    .select({ id: session.activeOrganizationId })
    .from(session)
    .where(eq(session.userId, userId))
    .orderBy(desc(session.updatedAt))
    .limit(1);
  return latest?.id ? resolveSpace(userId, latest.id) : null;
}

/** A team the user belongs to, or null for Personal; undefined if not theirs. */
async function resolveSpace(userId: string, id: string) {
  if (id === PERSONAL) return null;
  const [row] = await db
    .select({ id: organization.id, name: organization.name })
    .from(member)
    .innerJoin(organization, eq(organization.id, member.organizationId))
    .where(and(eq(member.organizationId, id), eq(member.userId, userId)))
    .limit(1);
  return row;
}

async function defaultTimeZone(userId: string) {
  const [row] = await db
    .select({ timeZone: user.timeZone })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  return resolveTimeZone(row?.timeZone ?? null);
}

/** Whether web search is set up, so the web tools can be listed. */
export async function hasWebSearch(userId: string) {
  return (await getUserWebSearch(userId)) !== null;
}

/**
 * Runs one external tool for a user. Returns the tool's own result, which
 * is `{ error }` for expected failures, like it is for the assistant.
 */
export async function runWorkspaceTool(
  userId: string,
  name: string,
  rawInput: unknown,
): Promise<unknown> {
  const info = workspaceTool(name);
  if (!info) return { error: `No tool named ${name}.` };
  // MCP tokens and agent grants outlive sessions; unverifying or a ban
  // stops them too.
  const denied = await workspaceAccessError(userId);
  if (denied) return { error: denied };
  const over = await overUsageLimit(userId, info.web ? "web" : "tools");
  if (over) return { error: over };
  const parsed = info.inputSchema.safeParse(rawInput ?? {});
  if (!parsed.success) {
    return { error: `Invalid input: ${z.prettifyError(parsed.error)}` };
  }
  const {
    space: spaceId,
    timeZone,
    ...input
  } = parsed.data as {
    space?: string;
    timeZone?: string;
  } & Record<string, unknown>;

  const space =
    spaceId === undefined
      ? await defaultSpace(userId)
      : await resolveSpace(userId, spaceId);
  if (space === undefined) {
    return { error: "No space with that id, or you're not a member." };
  }
  const search = info.web ? await getUserWebSearch(userId) : null;
  if (info.web && !search) {
    return { error: "Web search isn't set up. Turn it on in AI settings." };
  }

  const tools: Record<string, unknown> = toolsFor({
    userId,
    space,
    timeZone: timeZone
      ? validTimeZone(timeZone)
      : await defaultTimeZone(userId),
    search,
  });
  const definition = tools[name] as {
    execute?: (input: unknown, options: unknown) => unknown;
  };
  if (!definition?.execute) return { error: `${name} can't run here.` };
  return definition.execute(input, {
    toolCallId: crypto.randomUUID(),
    messages: [],
    context: undefined,
  });
}
