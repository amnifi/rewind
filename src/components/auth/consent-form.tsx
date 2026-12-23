"use client";

import {
  CheckIcon,
  FileTextIcon,
  KeyRoundIcon,
  type LucideIcon,
  MailIcon,
  PencilIcon,
  RefreshCwIcon,
  ShieldCheckIcon,
  UserIcon,
} from "lucide-react";
import { useState } from "react";
import { UserAvatar } from "@/components/app/user-menu";
import { AuthError, AuthHeader } from "@/components/auth/auth-fields";
import { IconTile } from "@/components/brand/primitives";
import { LogoMark } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { authClient } from "@/lib/auth-client";

const scopeLabels: Record<string, { icon: LucideIcon; label: string }> = {
  openid: { icon: KeyRoundIcon, label: "Confirm who you are" },
  profile: { icon: UserIcon, label: "See your name and picture" },
  email: { icon: MailIcon, label: "See your email address" },
  offline_access: {
    icon: RefreshCwIcon,
    label: "Stay connected when you're away",
  },
  "mcp:read": {
    icon: FileTextIcon,
    label: "Read your revisions, categories and teams",
  },
  "mcp:write": {
    icon: PencilIcon,
    label: "Create, change and trash revisions and categories",
  },
};

export function ConsentForm({
  clientName,
  clientUri,
  scopes,
  user,
}: {
  clientName: string;
  clientUri: string | null;
  scopes: string[];
  user: { name: string; email: string };
}) {
  const [pending, setPending] = useState<"allow" | "deny" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function respond(accept: boolean) {
    setPending(accept ? "allow" : "deny");
    setError(null);
    const { data, error } = await authClient.oauth2.consent({ accept });
    if (error || !data?.url) {
      setError(error?.message ?? "Could not complete the request");
      setPending(null);
      return;
    }
    window.location.href = data.url;
  }

  return (
    <>
      <div
        aria-hidden="true"
        className="mb-6 flex animate-pop items-center gap-3"
      >
        <span className="grid size-12 place-items-center rounded-2xl border bg-card text-lg font-black text-foreground uppercase">
          {clientName.trim().charAt(0) || "?"}
        </span>
        <span className="flex items-center gap-1">
          <span className="size-1.5 rounded-full bg-primary/30" />
          <span className="size-1.5 rounded-full bg-primary/60" />
          <span className="size-1.5 rounded-full bg-primary" />
        </span>
        <LogoMark className="size-12" />
      </div>
      <AuthHeader
        eyebrow="Connect an app"
        title={`Allow ${clientName}?`}
        description={`${clientName} wants to access your Rewind account.`}
      />
      <div className="flex flex-col gap-4">
        <AuthError message={error} />
        <div className="flex items-center gap-3 rounded-2xl border bg-card p-3.5">
          <UserAvatar user={user} className="size-10" />
          <div className="min-w-0 text-sm">
            <p className="truncate font-bold text-foreground">{user.name}</p>
            <p className="truncate text-muted-foreground">{user.email}</p>
          </div>
        </div>
        <div className="rounded-2xl border bg-card">
          <p className="px-4 pt-3.5 pb-1 text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
            It will be able to
          </p>
          <ul className="flex flex-col divide-y px-4">
            {scopes.map((scope) => {
              const known = scopeLabels[scope];
              return (
                <li
                  key={scope}
                  className="flex items-center gap-3 py-2.5 text-sm font-semibold"
                >
                  <IconTile icon={known?.icon ?? CheckIcon} size="xs" />
                  <span className="min-w-0 break-words">
                    {known?.label ?? scope}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
        {clientUri ? (
          <p className="flex items-start gap-1.5 text-xs break-all text-muted-foreground">
            <ShieldCheckIcon className="mt-px size-3.5 shrink-0 text-primary" />
            <span>
              Only allow apps you trust. This app is from {clientUri}.
            </span>
          </p>
        ) : null}
        <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row">
          <Button
            variant="outline"
            size="lg"
            className="flex-1"
            disabled={pending !== null}
            onClick={() => respond(false)}
          >
            {pending === "deny" && <Spinner />}
            Deny
          </Button>
          <Button
            size="lg"
            className="flex-1"
            disabled={pending !== null}
            onClick={() => respond(true)}
          >
            {pending === "allow" && <Spinner />}
            Allow access
          </Button>
        </div>
      </div>
    </>
  );
}
