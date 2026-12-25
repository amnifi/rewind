import { and, desc, eq, gt } from "drizzle-orm";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import { SignOutButton } from "@/components/app/sign-out-button";
import { PresenceSettings } from "@/components/profile/presence-settings";
import {
  ConnectedAccounts,
  DeleteAccount,
  EmailForm,
  GenderForm,
  PasswordForm,
  ProfileForm,
  SessionList,
} from "@/components/profile/profile-forms";
import { ApiKeys } from "@/components/settings/api-keys";
import { Connections } from "@/components/settings/connections";
import {
  SettingsSection,
  SettingsTitle,
} from "@/components/settings/settings-panels";
import { UsageAnalytics } from "@/components/settings/usage-analytics";
import { Skeleton } from "@/components/ui/skeleton";
import { db } from "@/db";
import { session as sessionTable } from "@/db/schema";
import { listApiKeys, MAX_API_KEYS } from "@/lib/api-keys";
import { isGoogleEnabled } from "@/lib/app-settings";
import { auth, mcpResource } from "@/lib/auth";
import { listConnections } from "@/lib/connections";
import { notesSignInEnabled } from "@/lib/notes-oauth";
import { getShowOnline } from "@/lib/presence";
import { getCurrentSession } from "@/lib/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Account" };

export default function ProfilePage() {
  return (
    <div className="flex w-full min-w-0 flex-col gap-7 sm:gap-8">
      <SettingsTitle
        title="Account"
        description="Your account details, sign-in methods, devices and connected apps."
        actions={<SignOutButton />}
      />
      <Suspense fallback={<ProfileSkeleton />}>
        <Profile />
      </Suspense>
    </div>
  );
}

async function Profile() {
  const { user, session } = await getCurrentSession();
  const requestHeaders = await headers();
  // Read sessions directly: auth.api.listSessions requires a "fresh" session
  // (signed in within freshAge) and throws for anyone signed in longer.
  const [sessions, accounts, connections, apiKeys, showOnline] =
    await Promise.all([
      db
        .select()
        .from(sessionTable)
        .where(
          and(
            eq(sessionTable.userId, user.id),
            gt(sessionTable.expiresAt, new Date()),
          ),
        )
        .orderBy(desc(sessionTable.updatedAt)),
      auth.api.listUserAccounts({ headers: requestHeaders }),
      listConnections(user.id),
      listApiKeys(user.id),
      getShowOnline(user.id),
    ]);
  const hasPassword = accounts.some(
    (account) => account.providerId === "credential",
  );
  const google = accounts.find((account) => account.providerId === "google");
  const notes = accounts.find((account) => account.providerId === "notes");

  return (
    <>
      <SettingsSection
        title="Profile"
        description="How you appear to people in your organizations."
      >
        <ProfileForm
          user={{ name: user.name, email: user.email, image: user.image }}
        />
      </SettingsSection>

      <SettingsSection
        title="About you"
        description="Private: never shown to other people. Leave it unset if you'd rather not say."
      >
        <GenderForm gender={user.gender} />
      </SettingsSection>

      <SettingsSection
        title="Online status"
        description="Who can see when you're using Rewind."
      >
        <PresenceSettings showOnline={showOnline} />
      </SettingsSection>

      <SettingsSection
        title="Email"
        description="Used to sign in and to receive invitations."
      >
        <EmailForm email={user.email} verified={user.emailVerified} />
      </SettingsSection>

      {hasPassword ? (
        <SettingsSection
          title="Password"
          description="Use at least 8 characters."
        >
          <PasswordForm />
        </SettingsSection>
      ) : null}

      {isGoogleEnabled() || google || notesSignInEnabled || notes ? (
        <SettingsSection
          title="Connected accounts"
          description="Other ways to sign in to this account."
        >
          <ConnectedAccounts
            google={
              isGoogleEnabled() || google
                ? { account: google ? { id: google.id } : null }
                : null
            }
            notes={
              notesSignInEnabled || notes
                ? { account: notes ? { id: notes.id } : null }
                : null
            }
            canDisconnect={accounts.length > 1}
          />
        </SettingsSection>
      ) : null}

      <SettingsSection
        title="Sessions"
        description="Devices signed in to your account."
      >
        <SessionList
          currentToken={session.token}
          sessions={sessions
            // Admin "view as" sessions belong to the admin, not the user.
            .filter((s) => !s.impersonatedBy)
            .map((s) => ({
              id: s.id,
              token: s.token,
              userAgent: s.userAgent,
              ipAddress: s.ipAddress,
              createdAt: s.createdAt.toISOString(),
              updatedAt: s.updatedAt.toISOString(),
            }))}
        />
      </SettingsSection>

      <SettingsSection
        title="Apps and agents"
        description="MCP clients and AI agents that work in your revisions for you."
      >
        <Connections
          apps={connections.apps}
          agents={connections.agents}
          mcpUrl={mcpResource}
        />
      </SettingsSection>

      <SettingsSection
        title="API keys"
        description="Long-lived keys for scripts and MCP clients that can't sign in through a browser."
      >
        <ApiKeys keys={apiKeys} max={MAX_API_KEYS} />
      </SettingsSection>

      <UsageAnalytics />

      <SettingsSection
        danger
        title="Danger zone"
        description="Permanently removes your account, sessions and memberships. Organizations you own must be deleted or handed over first. This can't be undone."
      >
        <DeleteAccount hasPassword={hasPassword} />
      </SettingsSection>
    </>
  );
}

function ProfileSkeleton() {
  return (
    <>
      {["h-40", "h-14", "h-16", "h-28", "h-48", "h-36"].map((height) => (
        <div key={height} className="flex flex-col gap-2">
          <Skeleton className="mx-4 h-3.5 w-24" />
          <Skeleton className={cn("w-full rounded-3xl", height)} />
        </div>
      ))}
    </>
  );
}
