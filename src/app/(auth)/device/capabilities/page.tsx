import { and, eq, gt, isNull, or } from "drizzle-orm";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AgentApprovalForm } from "@/components/auth/agent-approval-form";
import { AuthError, AuthHeader } from "@/components/auth/auth-fields";
import { Skeleton } from "@/components/ui/skeleton";
import { db } from "@/db";
import {
  agent,
  agentCapabilityGrant,
  agentHost,
  approvalRequest,
} from "@/db/schema";
import { agentApprovalPage, auth } from "@/lib/auth";
import { workspaceTool } from "@/lib/workspace-tools";

export const metadata: Metadata = { title: "Approve an agent" };

export default function AgentApprovalPage({
  searchParams,
}: PageProps<"/device/capabilities">) {
  return (
    <Suspense fallback={<ApprovalSkeleton />}>
      <Approval searchParams={searchParams} />
    </Suspense>
  );
}

const first = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

async function Approval({
  searchParams,
}: {
  searchParams: PageProps<"/device/capabilities">["searchParams"];
}) {
  const query = await searchParams;
  const agentId = first(query.agent_id) ?? "";
  const code = first(query.code) ?? "";

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    const here = `${agentApprovalPage}?${new URLSearchParams({ agent_id: agentId, code })}`;
    redirect(`/login?next=${encodeURIComponent(here)}`);
  }

  const now = new Date();
  const [found] = agentId
    ? await db
        .select({
          id: agent.id,
          name: agent.name,
          hostName: agentHost.name,
        })
        .from(agent)
        .innerJoin(agentHost, eq(agentHost.id, agent.hostId))
        .innerJoin(approvalRequest, eq(approvalRequest.agentId, agent.id))
        .where(
          and(
            eq(agent.id, agentId),
            or(isNull(agent.userId), eq(agent.userId, session.user.id)),
            eq(approvalRequest.status, "pending"),
            eq(approvalRequest.method, "device_authorization"),
            gt(approvalRequest.expiresAt, now),
          ),
        )
        .limit(1)
    : [];

  if (!found) {
    return (
      <>
        <AuthHeader
          eyebrow="Approve an agent"
          title="Nothing to approve"
          description="This request was already answered or has expired. Start again from the agent."
        />
        <AuthError message="No pending request for this link." />
      </>
    );
  }

  const pending = await db
    .select({ capability: agentCapabilityGrant.capability })
    .from(agentCapabilityGrant)
    .where(
      and(
        eq(agentCapabilityGrant.agentId, found.id),
        eq(agentCapabilityGrant.status, "pending"),
      ),
    );
  const capabilities = [...new Set(pending.map((row) => row.capability))].map(
    (name) => {
      const info = workspaceTool(name);
      return {
        name,
        kind: info?.destructive
          ? ("remove" as const)
          : info?.write
            ? ("change" as const)
            : ("read" as const),
      };
    },
  );

  return (
    <AgentApprovalForm
      agentId={found.id}
      agentName={found.name}
      hostName={found.hostName}
      code={code}
      capabilities={capabilities}
      user={{ name: session.user.name, email: session.user.email }}
    />
  );
}

function ApprovalSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="size-12 rounded-2xl" />
      <Skeleton className="h-10 w-56 max-w-full" />
      <Skeleton className="h-4 w-64 max-w-full" />
      <Skeleton className="h-16 w-full rounded-2xl" />
      <Skeleton className="h-11 w-full rounded-xl" />
      <Skeleton className="h-36 w-full rounded-2xl" />
      <Skeleton className="h-11 w-full rounded-full" />
    </div>
  );
}
