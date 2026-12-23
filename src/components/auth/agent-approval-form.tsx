"use client";

import {
  BotIcon,
  CheckCircle2Icon,
  EyeIcon,
  PencilIcon,
  ShieldCheckIcon,
  Trash2Icon,
  XCircleIcon,
} from "lucide-react";
import { useId, useRef, useState } from "react";
import { respondToAgent } from "@/app/(auth)/device/capabilities/actions";
import { UserAvatar } from "@/components/app/user-menu";
import { AuthError, AuthHeader } from "@/components/auth/auth-fields";
import { IconTile } from "@/components/brand/primitives";
import { LogoMark } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";

type Capability = { name: string; kind: "read" | "change" | "remove" };

const groups = [
  { kind: "read", icon: EyeIcon, label: "Read" },
  { kind: "change", icon: PencilIcon, label: "Create and change" },
  { kind: "remove", icon: Trash2Icon, label: "Trash and delete" },
] as const;

const readable = (name: string) => name.replaceAll("_", " ");

export function AgentApprovalForm({
  agentId,
  agentName,
  hostName,
  code: initialCode,
  capabilities,
  user,
}: {
  agentId: string;
  agentName: string;
  hostName: string | null;
  code: string;
  capabilities: Capability[];
  user: { name: string; email: string };
}) {
  const codeRef = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const [code, setCode] = useState(initialCode);
  const [pending, setPending] = useState<"approve" | "deny" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<"approve" | "deny" | null>(null);

  async function respond(action: "approve" | "deny") {
    if (pending !== null) return;
    if (action === "approve" && !code.trim()) {
      setError("Enter the code the agent shows.");
      codeRef.current?.focus();
      return;
    }
    setPending(action);
    setError(null);
    const result = await respondToAgent({ agentId, code, action });
    setPending(null);
    if ("error" in result) {
      setError(result.error);
      codeRef.current?.focus();
    } else setDone(action);
  }

  if (done) {
    return (
      <>
        <IconTile
          icon={done === "approve" ? CheckCircle2Icon : XCircleIcon}
          className="mb-6"
        />
        <AuthHeader
          eyebrow="Approve an agent"
          title={done === "approve" ? "Agent approved" : "Request denied"}
          description={
            done === "approve"
              ? `${agentName} can now work in your Rewind. You can go back to it; revoke it any time in Settings > Account.`
              : `${agentName} didn't get access. You can close this page.`
          }
        />
      </>
    );
  }

  return (
    <>
      <div
        aria-hidden="true"
        className="mb-6 flex animate-pop items-center gap-3"
      >
        <span className="grid size-12 place-items-center rounded-2xl border bg-card text-foreground">
          <BotIcon className="size-6" />
        </span>
        <span className="flex items-center gap-1">
          <span className="size-1.5 rounded-full bg-primary/30" />
          <span className="size-1.5 rounded-full bg-primary/60" />
          <span className="size-1.5 rounded-full bg-primary" />
        </span>
        <LogoMark className="size-12" />
      </div>
      <AuthHeader
        eyebrow="Approve an agent"
        title={`Allow ${agentName}?`}
        description={
          hostName
            ? `${agentName} on ${hostName} wants to work in your Rewind account.`
            : `${agentName} wants to work in your Rewind account.`
        }
      />
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          respond("approve");
        }}
      >
        <AuthError id={errorId} message={error} />
        <div className="flex items-center gap-3 rounded-2xl border bg-card p-3.5">
          <UserAvatar user={user} className="size-10" />
          <div className="min-w-0 text-sm">
            <p className="truncate font-bold text-foreground">{user.name}</p>
            <p translate="no" className="truncate text-muted-foreground">
              {user.email}
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="agent-code">Code shown by the agent</Label>
          <Input
            id="agent-code"
            ref={codeRef}
            name="code"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            value={code}
            onChange={(event) => setCode(event.target.value)}
            autoComplete="one-time-code"
            autoCapitalize="characters"
            spellCheck={false}
            required
            className="uppercase tabular-nums"
          />
        </div>
        <div className="rounded-2xl border bg-card">
          <p className="px-4 pt-3.5 pb-1 text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
            It will be able to
          </p>
          <ul className="flex flex-col divide-y px-4">
            {groups.map((group) => {
              const names = capabilities
                .filter((capability) => capability.kind === group.kind)
                .map((capability) => readable(capability.name));
              if (!names.length) return null;
              return (
                <li
                  key={group.kind}
                  className="flex items-start gap-3 py-2.5 text-sm"
                >
                  <IconTile icon={group.icon} size="xs" />
                  <span className="min-w-0 break-words">
                    <span className="font-semibold">{group.label}</span>
                    <span className="block text-xs text-muted-foreground">
                      {names.join(", ")}
                    </span>
                  </span>
                </li>
              );
            })}
            {!capabilities.length ? (
              <li className="py-2.5 text-sm text-muted-foreground">
                Connect to your account, without any tools yet.
              </li>
            ) : null}
          </ul>
        </div>
        <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
          <ShieldCheckIcon className="mt-px size-3.5 shrink-0 text-primary" />
          <span>
            Only approve an agent you started yourself, and check the code
            matches the one it shows.
          </span>
        </p>
        <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row">
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="flex-1"
            disabled={pending !== null}
            onClick={() => respond("deny")}
          >
            {pending === "deny" && <Spinner />}
            Deny
          </Button>
          <Button
            type="submit"
            size="lg"
            className="flex-1"
            disabled={pending !== null}
          >
            {pending === "approve" && <Spinner />}
            Approve
          </Button>
        </div>
      </form>
    </>
  );
}
