import { CircleAlertIcon } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { AiSharing } from "@/components/admin/ai-sharing";
import { AiSettingsForm } from "@/components/settings/ai-settings-form";
import {
  SettingsSection,
  SettingsTitle,
  settingsNoticeClass,
} from "@/components/settings/settings-panels";
import { WebSearchForm } from "@/components/settings/web-search-form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { getAppAiSettings } from "@/lib/ai";
import { toAiSettingsView } from "@/lib/ai-settings";
import { secretboxConfigured } from "@/lib/secretbox";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Server AI" };

export default function AdminAiPage() {
  return (
    <div className="flex w-full min-w-0 flex-col gap-7 sm:gap-8">
      <Suspense fallback={<AdminAiSkeleton />}>
        <AdminAiGate />
      </Suspense>
    </div>
  );
}

async function AdminAiGate() {
  // The layout checks too; this keeps the page's data behind it as well.
  await requireAdmin();
  return (
    <>
      <SettingsTitle
        title="Server AI"
        description="Models and web search for the whole server, for people who haven't set up their own."
      />
      <AppAiSettings />
    </>
  );
}

async function AppAiSettings() {
  if (!secretboxConfigured()) {
    return (
      <Alert className={settingsNoticeClass}>
        <CircleAlertIcon />
        <AlertDescription>
          AI settings aren't available yet: the server has no
          SECRETS_ENCRYPTION_KEY to store API keys with.
        </AlertDescription>
      </Alert>
    );
  }
  const { settings, shared } = await getAppAiSettings();
  const view = toAiSettingsView(settings);
  return (
    <>
      <SettingsSection
        title="Sharing"
        description="Whether everyone on this server can use these settings."
      >
        <AiSharing shared={shared} />
      </SettingsSection>
      <AiSettingsForm settings={view} scope="app" />
      <SettingsSection
        title="Web search"
        description="The server's SearXNG instance. Saved separately from the models above."
      >
        <WebSearchForm settings={view.webSearch} scope="app" />
      </SettingsSection>
    </>
  );
}

function AdminAiSkeleton() {
  return (
    <div className="flex flex-col gap-7 sm:gap-8">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-9 w-40 sm:h-10" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      <Skeleton className="h-16 w-full rounded-3xl" />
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
