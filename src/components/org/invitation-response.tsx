"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AuthError } from "@/components/auth/auth-fields";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { authClient } from "@/lib/auth-client";

export function InvitationResponse({ invitationId }: { invitationId: string }) {
  const router = useRouter();
  const [pending, setPending] = useState<"accept" | "reject" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function respond(accept: boolean) {
    setPending(accept ? "accept" : "reject");
    setError(null);
    const { data, error } = accept
      ? await authClient.organization.acceptInvitation({ invitationId })
      : await authClient.organization.rejectInvitation({ invitationId });
    if (error) {
      setError(error.message ?? "Something went wrong");
      setPending(null);
      return;
    }
    if (accept && data && "member" in data && data.member) {
      const { data: org, error: activeError } =
        await authClient.organization.setActive({
          organizationId: data.member.organizationId,
        });
      if (activeError) {
        toast.failed("Couldn't switch to the organization", activeError);
      } else {
        toast.success(`Joined ${org?.name ?? "the organization"}`);
      }
      router.push("/app/settings/team");
    } else {
      if (accept) toast.success("Invitation accepted");
      else toast.info("Invitation declined");
      router.push("/app");
    }
    router.refresh();
  }

  return (
    <div className="flex w-full flex-col gap-4">
      <AuthError message={error} />
      <div className="flex flex-col-reverse gap-2 sm:flex-row">
        <Button
          variant="outline"
          className="h-12 flex-1 sm:h-10"
          disabled={pending !== null}
          onClick={() => respond(false)}
        >
          {pending === "reject" && <Spinner />}
          Decline
        </Button>
        <Button
          className="h-12 flex-1 sm:h-10"
          disabled={pending !== null}
          onClick={() => respond(true)}
        >
          {pending === "accept" && <Spinner />}
          Accept invitation
        </Button>
      </div>
    </div>
  );
}
