import { connection, NextResponse } from "next/server";
import { auth } from "@/lib/auth";

// Agent Auth discovery belongs at the site root, outside /api/auth. Built
// per request so its URLs follow the runtime BETTER_AUTH_URL.
export async function GET() {
  await connection();
  return NextResponse.json(await auth.api.getAgentConfiguration());
}
