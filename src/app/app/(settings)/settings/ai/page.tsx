import { CircleAlertIcon } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { AiSettingsForm } from "@/components/settings/ai-settings-form";
import {
  SettingsSection,
  SettingsTitle,
  settingsNoticeClass,
} from "@/components/settings/settings-panels";
import { WebSearchForm } from "@/components/settings/web-search-form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { getEffectiveAiSettings, getUserAiSettings } from "@/lib/ai";
import { toAiSettingsView } from "@/lib/ai-settings";
import { secretboxConfigured } from "@/lib/secretbox";
import { getCurrentSession } from "@/lib/session";

export const metadata: Metadata = { title: "AI" };

export default function AiSettingsPage() {
  return (
    <div className="flex w-full min-w-0 flex-col gap-7 sm:gap-8">
      <SettingsTitle
        title="AI"
        description="Connect OpenAI, Claude, OpenRouter or other OpenAI-compatible providers with your own API keys, choose the models Rewind uses for you, and set up web search."
      />
      <Suspense fallback={<AiSettingsSkeleton />}>
        <AiSettings />
      </Suspense>
    </div>
  );
}

async function AiSettings() {
  const { user, session } = await getCurrentSession();
  if (!secretboxConfigured()) {
    return (
      <Notice>
        AI settings aren't available yet: the server has no
        SECRETS_ENCRYPTION_KEY to store API keys with.
      </Notice>
    );
  }
  if (session.impersonatedBy) {
    return (
      <Notice>
        AI settings and keys belong to the person you're viewing as, so they're
        hidden.
      </Notice>
    );
  }
  const [own, { fromApp, freeOnly }] = await Promise.all([
    getUserAiSettings(user.id),
    getEffectiveAiSettings(user.id),
  ]);
  const settings = toAiSettingsView(own);
  const shared = [
    fromApp.models ? "models" : null,
    fromApp.webSearch ? "web search" : null,
  ].filter(Boolean);
  return (
    <>
      {shared.length ? (
        <Notice>
          You're using this server's {shared.join(" and ")}, set up by an admin
          {freeOnly ? ", limited to free models" : ""}. Add your own below to
          use yours instead.
        </Notice>
      ) : null}
      <AiSettingsForm settings={settings} />
      <SettingsSection
        title="Web search"
        description="Your own SearXNG instance. Saved separately from the models above."
      >
        <WebSearchForm settings={settings.webSearch} />
      </SettingsSection>
    </>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <Alert className={settingsNoticeClass}>
      <CircleAlertIcon />
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  );
}

function AiSettingsSkeleton() {
  return (
    <div className="flex flex-col gap-7 sm:gap-8">
      <div className="flex flex-col gap-2">
        <Skeleton className="mx-4 h-3.5 w-28" />
        <div className="grid gap-3 md:grid-cols-2">
          <Skeleton className="h-72 rounded-3xl" />
          <Skeleton className="h-72 rounded-3xl" />
          <Skeleton className="h-96 rounded-3xl" />
        </div>
        <Skeleton className="h-10 w-full sm:w-64" />
      </div>
      <div className="flex flex-col gap-2">
        <Skeleton className="mx-4 h-3.5 w-28" />
        <Skeleton className="h-80 rounded-3xl" />
      </div>
    </div>
  );
}
