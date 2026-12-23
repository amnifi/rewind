import { MailOpenIcon } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { InvitationResponse } from "@/components/org/invitation-response";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { auth } from "@/lib/auth";
import { getCurrentSession } from "@/lib/session";

export const metadata: Metadata = { title: "Invitation" };

// `?id=` rather than a `[id]` segment: an unknown dynamic param would make
// the shell's pathname-driven chrome (sidebar, top bar) block prerendering.
export default function InvitationPage({
  searchParams,
}: PageProps<"/app/invitations">) {
  return (
    <div className="mx-auto flex w-full max-w-lg flex-col px-4 pt-6 sm:px-6 sm:pt-12">
      <div className="flex animate-rise flex-col items-center gap-5 rounded-3xl bg-muted p-5 text-center sm:p-8">
        <span
          aria-hidden="true"
          className="grid size-16 -rotate-6 place-items-center rounded-3xl bg-primary/10 text-primary ring-1 ring-primary/20 ring-inset [&_svg]:size-7 [&_svg]:fill-primary/15"
        >
          <MailOpenIcon />
        </span>
        <Suspense fallback={<InvitationSkeleton />}>
          <Invitation searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}

async function Invitation({
  searchParams,
}: {
  searchParams: PageProps<"/app/invitations">["searchParams"];
}) {
  const { id } = await searchParams;
  const session = await getCurrentSession();
  // Throws unless the invitation is addressed to the signed-in email.
  const invitation =
    typeof id === "string"
      ? await auth.api
          .getInvitation({ query: { id }, headers: await headers() })
          .catch(() => null)
      : null;

  if (invitation?.status !== "pending") {
    return (
      <div className="space-y-1">
        <h1 className="text-xl font-extrabold tracking-tight">
          Invitation not available
        </h1>
        <p className="text-sm text-muted-foreground">
          It may have expired or been cancelled, or it was sent to an email
          other than {session.user.email}.
        </p>
        <Button
          variant="outline"
          size="lg"
          className="mt-4 h-12 sm:h-11"
          nativeButton={false}
          render={<Link href="/app" />}
        >
          Go to home
        </Button>
      </div>
    );
  }

  return (
    <>
      <div className="space-y-1">
        <p className="text-[0.8125rem] font-semibold tracking-wide text-primary uppercase">
          You're invited
        </p>
        <h1 className="text-[1.75rem]/tight font-extrabold tracking-tight wrap-anywhere text-balance sm:text-[2.125rem]/tight">
          Join {invitation.organizationName}
        </h1>
      </div>
      <dl className="flex w-full flex-col divide-y divide-foreground/7 overflow-hidden rounded-2xl bg-background text-left">
        <div className="flex min-h-12 items-center justify-between gap-3 px-4 py-2.5">
          <dt className="shrink-0 text-[0.9375rem] font-semibold">
            Invited by
          </dt>
          <dd
            translate="no"
            className="min-w-0 truncate text-[0.9375rem] text-muted-foreground"
          >
            {invitation.inviterEmail}
          </dd>
        </div>
        <div className="flex min-h-12 items-center justify-between gap-3 px-4 py-2.5">
          <dt className="shrink-0 text-[0.9375rem] font-semibold">Role</dt>
          <dd>
            <span className="inline-flex h-6 items-center rounded-full bg-primary/10 px-2.5 text-xs font-bold text-primary capitalize">
              {invitation.role}
            </span>
          </dd>
        </div>
      </dl>
      <InvitationResponse invitationId={invitation.id} />
    </>
  );
}

function InvitationSkeleton() {
  return (
    <>
      <div className="flex flex-col items-center gap-2">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-8 w-56" />
      </div>
      <Skeleton className="h-24 w-full rounded-2xl" />
      <Skeleton className="h-12 w-full rounded-full sm:h-10" />
    </>
  );
}
