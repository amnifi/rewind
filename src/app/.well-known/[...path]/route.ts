import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";

// OAuth discovery lives at the site root (RFC 8414 / RFC 9728), outside
// /api/auth. The OAuth provider and MCP plugins answer these paths from
// auth.handler, so hand them over unchanged.
export const { GET } = toNextJsHandler(auth);
