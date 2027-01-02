import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getEffectiveAiSettings, webSearchTarget } from "@/lib/ai";
import { assistantProviders } from "@/lib/ai-settings";
import { resolveTarget } from "@/lib/ai-target";
import { auth } from "@/lib/auth";
import { secretboxConfigured } from "@/lib/secretbox";

/**
 * What AI can offer: a text model and web search for the assistant panel.
 */
export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ message: "Not signed in" }, { status: 401 });
  }
  if (session.session.impersonatedBy || !secretboxConfigured()) {
    return NextResponse.json({
      text: false,
      webSearch: false,
    });
  }
  const resolved = await getEffectiveAiSettings(session.user.id);
  const { settings } = resolved;
  const search = settings.webSearch.enabled
    ? webSearchTarget(settings.webSearch, "user")
    : null;
  return NextResponse.json(
    {
      providers: assistantProviders(resolved),
      text: (await resolveTarget(resolved, settings.models.text)) !== null,
      webSearch: search !== null,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
