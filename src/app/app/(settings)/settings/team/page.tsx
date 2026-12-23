import { Building2Icon } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import { Illustration } from "@/components/brand/illustrations";
import { StatusPill } from "@/components/brand/primitives";
import {
  CreateOrgButton,
  InvitationList,
  InviteMemberForm,
  MemberList,
  OrgDangerZone,
  OrgDetailsForm,
} from "@/components/org/org-manage";
import {
  SettingsSection,
  SettingsTitle,
} from "@/components/settings/settings-panels";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { auth } from "@/lib/auth";
import { teamPresence } from "@/lib/presence";
import { getCurrentSession } from "@/lib/session";

export const metadata: Metadata = { title: "Organization" };

export default function OrganizationPage() {
  return (
    <div className="flex w-full min-w-0 flex-col gap-7 sm:gap-8">
      <Suspense fallback={<OrganizationSkeleton />}>
        <Organization />
      </Suspense>
    </div>
  );
}

async function Organization() {
  const session = await getCurrentSession();
  const org = session.session.activeOrganizationId
    ? await auth.api
        .getFullOrganization({ headers: await headers() })
        .catch(() => null)
    : null;

  if (!org) {
    return (
      <>
        <SettingsTitle
          title="Organization"
          description="Work with your team in a shared space."
        />
        <Empty className="animate-rise rounded-3xl bg-muted px-4 py-12 sm:py-16">
          <EmptyHeader>
            <EmptyMedia>
              <Illustration kind="team" />
            </EmptyMedia>
            <EmptyTitle>No organization selected</EmptyTitle>
            <EmptyDescription>
              Create one to work with your team, or pick an existing one from
              the switcher in the sidebar.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <CreateOrgButton />
          </EmptyContent>
        </Empty>
      </>
    );
  }

  const me = org.members.find((m) => m.userId === session.user.id);
  const roles = (me?.role ?? "").split(",").map((role) => role.trim());
  const isOwner = roles.includes("owner");
  const canManage = isOwner || roles.includes("admin");
  const pending = org.invitations.filter((inv) => inv.status === "pending");
  const presence = (await teamPresence(org.id, session.user)) ?? {};

  return (
    <>
      <SettingsTitle
        eyebrow={
          <StatusPill tone="violet" icon={Building2Icon}>
            {me?.role ?? "member"}
          </StatusPill>
        }
        title={org.name}
        description={<span translate="no">/{org.slug}</span>}
      />

      {canManage ? (
        <SettingsSection
          title="Details"
          description="How the organization appears to members."
        >
          <OrgDetailsForm
            key={org.id}
            organizationId={org.id}
            name={org.name}
            slug={org.slug}
          />
        </SettingsSection>
      ) : null}

      <SettingsSection
        title="Members"
        action={
          <span className="num text-[0.8125rem] font-medium text-muted-foreground">
            {`${org.members.length} ${org.members.length === 1 ? "person" : "people"}`}
          </span>
        }
      >
        <MemberList
          organizationId={org.id}
          currentUserId={session.user.id}
          canManage={canManage}
          isOwner={isOwner}
          members={org.members.map((m) => ({
            id: m.id,
            role: m.role,
            userId: m.userId,
            name: m.user.name,
            email: m.user.email,
            image: m.user.image ?? null,
            presence: presence[m.userId],
          }))}
        />
      </SettingsSection>

      {canManage ? (
        <SettingsSection
          title="Invitations"
          description="Invite people by email. Links expire after 48 hours."
        >
          <InviteMemberForm organizationId={org.id} isOwner={isOwner} />
          <InvitationList
            invitations={pending.map((inv) => ({
              id: inv.id,
              email: inv.email,
              role: inv.role,
              expiresAt: inv.expiresAt.toISOString(),
            }))}
          />
        </SettingsSection>
      ) : null}

      <OrgDangerZone
        organizationId={org.id}
        name={org.name}
        isOwner={isOwner}
      />
    </>
  );
}

function OrganizationSkeleton() {
  return (
    <>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-6 w-20 rounded-full" />
        <Skeleton className="h-9 w-56 sm:h-10" />
        <Skeleton className="h-4 w-24" />
      </div>
      <Skeleton className="h-40 w-full rounded-3xl" />
      <Skeleton className="h-56 w-full rounded-3xl" />
    </>
  );
}
