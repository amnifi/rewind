import { requireMcpAuth } from "@better-auth/mcp";
import {
  type AuthInfo,
  createMcpHandler,
  McpServer,
  type ScopeChallengeHandler,
} from "@modelcontextprotocol/server";
import { verifyApiKey } from "@/lib/api-keys";
import { auth, mcpResource } from "@/lib/auth";
import { MCP_INSTRUCTIONS } from "@/lib/mcp-prompt";
import { workspaceAccessError } from "@/lib/user-verification";
import {
  hasWebSearch,
  runWorkspaceTool,
  WORKSPACE_TOOLS,
} from "@/lib/workspace-tools";

// Agent-style clients can chain a batch of slow writes in one call.
export const maxDuration = 120;

function result(value: unknown) {
  const failed =
    !!value &&
    typeof value === "object" &&
    "error" in value &&
    typeof value.error === "string" &&
    !("items" in value);
  return {
    content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }],
    ...(failed ? { isError: true } : {}),
  };
}

/** Writes step up to `mcp:write`, keeping the scopes already granted. */
const writeScope: ScopeChallengeHandler = ({ authInfo }) => {
  if (!authInfo || authInfo.scopes.includes("mcp:write")) return undefined;
  return {
    scopes: [...new Set(["mcp:read", ...authInfo.scopes, "mcp:write"])] as [
      string,
      ...string[],
    ],
    errorDescription: "Writing needs the mcp:write scope",
  };
};

/**
 * A fresh server per request, scoped to the token's user (`sub`): the same
 * workspace tools as the in-app assistant. Writes need `mcp:write`, so a
 * read-only connection gets a step-up challenge instead.
 */
async function createServer(userId: string) {
  const server = new McpServer(
    { name: "rewind", version: "0.2.0" },
    { instructions: MCP_INSTRUCTIONS },
  );
  const web = await hasWebSearch(userId);

  for (const info of WORKSPACE_TOOLS) {
    if (info.web && !web) continue;
    server.registerTool(
      info.name,
      {
        description: info.description,
        inputSchema: info.inputSchema,
        annotations: {
          readOnlyHint: !info.write,
          destructiveHint: info.destructive,
          openWorldHint: info.web,
        },
        ...(info.write ? { scopeChallenge: writeScope } : {}),
      },
      async (input) => result(await runWorkspaceTool(userId, info.name, input)),
    );
  }

  return server;
}

/** A JSON-RPC 401, the shape MCP clients expect from a refused call. */
function unauthorized(message: string) {
  return Response.json(
    { jsonrpc: "2.0", id: null, error: { code: -32001, message } },
    { status: 401 },
  );
}

/** Runs the tools for a caller, however they proved who they are. */
async function serve(request: Request, userId: string, authInfo: AuthInfo) {
  // Tokens outlive sessions: refuse banned or unverified accounts up front
  // (each tool checks again, for agent grants too).
  const denied = await workspaceAccessError(userId);
  if (denied) return new Response(denied, { status: 403 });
  // MCP 2026-07-28 only: stateless POSTs, no 2025 session handshake.
  const handler = createMcpHandler(() => createServer(userId), {
    legacy: "reject",
  });
  return handler.fetch(request, { authInfo });
}

const withAccessToken = requireMcpAuth(
  auth,
  async (request, claims) => {
    if (!claims.sub) {
      return new Response("Token has no subject", { status: 403 });
    }
    return serve(request, claims.sub, {
      token: "",
      clientId: String(claims.azp ?? claims.client_id ?? ""),
      scopes: String(claims.scope ?? "")
        .split(" ")
        .filter(Boolean),
      expiresAt: typeof claims.exp === "number" ? claims.exp : undefined,
      resource: new URL(mcpResource),
    });
  },
  { resource: mcpResource, requiredScopes: ["mcp:read"] },
);

/**
 * A personal API key (`x-api-key`) instead of the OAuth flow, for scripts
 * and clients that can't open a browser. A read-only key gets `mcp:read`
 * alone, so write tools refuse it. Without the header the request takes the
 * OAuth path, which answers an unauthenticated call with the challenge that
 * starts the flow.
 */
export async function POST(request: Request) {
  const key = request.headers.get("x-api-key");
  if (!key) return withAccessToken(request);
  const verified = await verifyApiKey(key);
  if ("error" in verified) return unauthorized(verified.error);
  return serve(request, verified.userId, {
    token: "",
    clientId: "api-key",
    scopes:
      verified.access === "write" ? ["mcp:read", "mcp:write"] : ["mcp:read"],
    resource: new URL(mcpResource),
  });
}
