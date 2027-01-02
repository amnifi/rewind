"use client";

import { format } from "date-fns";
import {
  LogOutIcon,
  MailIcon,
  PlusIcon,
  SendIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { useInBrowser } from "@/components/ago";
import { ChoiceSelect } from "@/components/app/choice-select";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { failureText, InlineError } from "@/components/app/inline-error";
import { pollPresence } from "@/components/app/poll-presence";
import {
  PresenceStatus,
  usePresenceOnline,
} from "@/components/app/presence-status";
import { UserAvatar } from "@/components/app/user-menu";
import { AuthError } from "@/components/auth/auth-fields";
import { StatusPill } from "@/components/brand/primitives";
import { CreateOrgDialog, slugify } from "@/components/org/create-org-dialog";
import {
  SettingsActionRow,
  SettingsCard,
  SettingsRowIcon,
  SettingsSection,
  settingsFormClass,
  settingsListClass,
} from "@/components/settings/settings-panels";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { useDateFormat } from "@/components/use-date-format";
import { authClient } from "@/lib/auth-client";
import { HEARTBEAT_MS, type Presence } from "@/lib/presence-time";

type OrgRole = "member" | "admin" | "owner";

const controlClass = "h-10 md:h-9";

function RoleSelect({
  value,
  onChange,
  allowOwner,
  disabled,
  id,
  label,
}: {
  value: string;
  onChange: (role: OrgRole) => void;
  allowOwner: boolean;
  disabled?: boolean;
  id?: string;
  label?: string;
}) {
  return (
    <ChoiceSelect<OrgRole>
      id={id}
      aria-label={label}
      value={value as OrgRole}
      disabled={disabled}
      onChange={onChange}
      options={[
        { value: "member", label: "Member" },
        { value: "admin", label: "Admin" },
        ...(allowOwner ? [{ value: "owner" as const, label: "Owner" }] : []),
      ]}
      className="sm:w-32"
    />
  );
}

export function CreateOrgButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button className={controlClass} onClick={() => setOpen(true)}>
        <PlusIcon data-icon="inline-start" />
        New organization
      </Button>
      <CreateOrgDialog open={open} onOpenChange={setOpen} />
    </>
  );
}

export function OrgDetailsForm({
  organizationId,
  name: initialName,
  slug: initialSlug,
}: {
  organizationId: string;
  name: string;
  slug: string;
}) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [slug, setSlug] = useState(initialSlug);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const slugRef = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const dirty = name !== initialName || slug !== initialSlug;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    // Nothing changed: stay put, no request.
    if (!dirty) return;
    if (!name.trim()) {
      setError("Enter a name for the organization.");
      nameRef.current?.focus();
      return;
    }
    if (!slugify(slug)) {
      setError("Enter a URL name: lowercase letters, numbers and dashes.");
      slugRef.current?.focus();
      return;
    }
    setPending(true);
    setError(null);
    const { error } = await authClient.organization.update({
      organizationId,
      data: { name: name.trim(), slug: slugify(slug) },
    });
    setPending(false);
    if (error) {
      setError(error.message ?? "Could not save changes");
      nameRef.current?.focus();
      return;
    }
    toast.success("Organization saved");
    router.refresh();
  }

  return (
    <form noValidate onSubmit={handleSubmit} className={settingsFormClass}>
      <FieldGroup className="gap-4">
        <AuthError id={errorId} message={error} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="org-detail-name">Name</FieldLabel>
            <Input
              id="org-detail-name"
              ref={nameRef}
              name="organization-name"
              autoComplete="off"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
              value={name}
              onChange={(event) => setName(event.target.value)}
              className={controlClass}
              required
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="org-detail-slug">URL name</FieldLabel>
            <Input
              id="org-detail-slug"
              ref={slugRef}
              name="organization-slug"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
              value={slug}
              onChange={(event) => setSlug(event.target.value)}
              className={controlClass}
              pattern="[a-z0-9\-]+"
              required
            />
            <FieldDescription>
              Links to this organization change when the URL name does.
            </FieldDescription>
          </Field>
        </div>
        <div className="flex items-center justify-end gap-4">
          <Button type="submit" className={controlClass} disabled={pending}>
            {pending && <Spinner />}
            Save changes
          </Button>
        </div>
      </FieldGroup>
    </form>
  );
}

type MemberRow = {
  id: string;
  role: string;
  userId: string;
  name: string;
  email: string;
  image: string | null;
  presence?: Presence;
};

export function MemberList({
  organizationId,
  currentUserId,
  canManage,
  isOwner,
  members,
}: {
  organizationId: string;
  currentUserId: string;
  canManage: boolean;
  isOwner: boolean;
  members: MemberRow[];
}) {
  const router = useRouter();
  const [removing, setRemoving] = useState<MemberRow | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [failure, setFailure] = useState<{
    id: string;
    message: string;
  } | null>(null);
  const presence = useTeamPresence(organizationId, members);

  async function changeRole(member: MemberRow, role: OrgRole) {
    setBusyId(member.id);
    setFailure(null);
    const { error } = await authClient.organization.updateMemberRole({
      organizationId,
      memberId: member.id,
      role,
    });
    setBusyId(null);
    if (error) {
      setFailure({
        id: member.id,
        message: failureText(`Couldn't change ${member.name}'s role`, error),
      });
      return;
    }
    toast.success(
      `${member.name} is now ${role === "member" ? "a" : "an"} ${role}`,
    );
    router.refresh();
  }

  return (
    <>
      <ul className={settingsListClass}>
        {members.map((member) => {
          const self = member.userId === currentUserId;
          const targetIsOwner = member.role.includes("owner");
          // Admins can't touch owners; nobody edits themselves here.
          const editable = canManage && !self && (isOwner || !targetIsOwner);
          return (
            <li
              key={member.id}
              className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:gap-4"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <MemberAvatar
                  member={member}
                  presence={presence[member.userId]}
                  self={self}
                />
                <div className="min-w-0">
                  <p className="truncate text-[0.9375rem] font-semibold">
                    {member.name}
                    {self ? (
                      <span className="font-normal text-muted-foreground">
                        {" "}
                        (you)
                      </span>
                    ) : null}
                  </p>
                  <p
                    translate="no"
                    className="truncate text-xs text-muted-foreground"
                  >
                    {member.email}
                  </p>
                  {self ? null : (
                    <div className="mt-1 flex">
                      <PresenceStatus presence={presence[member.userId]} />
                    </div>
                  )}
                  {failure?.id === member.id ? (
                    <InlineError message={failure.message} className="mt-1" />
                  ) : null}
                </div>
              </div>
              {editable ? (
                <div className="flex items-center gap-2 max-sm:pl-11">
                  <RoleSelect
                    label={`Role for ${member.name}`}
                    value={member.role}
                    allowOwner={isOwner}
                    disabled={busyId === member.id}
                    onChange={(role) => changeRole(member, role)}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-10 shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive md:size-9"
                    aria-label={`Remove ${member.name}`}
                    onClick={() => setRemoving(member)}
                  >
                    <Trash2Icon />
                  </Button>
                </div>
              ) : (
                <StatusPill
                  tone={targetIsOwner ? "violet" : "muted"}
                  className="self-start capitalize max-sm:ml-11 sm:self-center"
                >
                  {member.role}
                </StatusPill>
              )}
            </li>
          );
        })}
      </ul>
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title="Remove member?"
        description={`${removing?.name ?? "This person"} will lose access to the organization.`}
        confirmLabel="Remove"
        onConfirm={async () => {
          if (!removing) return;
          const { error } = await authClient.organization.removeMember({
            organizationId,
            memberIdOrEmail: removing.id,
          });
          if (error) return error.message ?? "Could not remove the member";
          toast.success(`Removed ${removing.name}`);
          router.refresh();
        }}
      />
    </>
  );
}

/**
 * Members' status, starting from the server's and refreshed while the page
 * is visible, so people coming and going show up without a reload.
 */
function useTeamPresence(organizationId: string, members: MemberRow[]) {
  // Tied to these members: after a change, the server's copy wins again.
  const key = `${organizationId}:${members.map((m) => m.userId).join(",")}`;
  const [live, setLive] = useState<{
    key: string;
    presence: Record<string, Presence>;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | undefined;

    function refresh() {
      pollPresence({ kind: "team", organizationId })
        .then((presence) => {
          if (!cancelled && presence) setLive({ key, presence });
        })
        .catch(() => {});
    }

    // Only a visible page polls; coming back refreshes at once.
    function poll() {
      clearInterval(timer);
      if (document.visibilityState === "visible") {
        timer = setInterval(refresh, HEARTBEAT_MS);
      }
    }

    function sync() {
      if (document.visibilityState === "visible") refresh();
      poll();
    }

    // The server's copy is fresh on mount; the first poll comes a beat later.
    poll();
    document.addEventListener("visibilitychange", sync);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [organizationId, key]);

  if (live?.key === key) return live.presence;
  return Object.fromEntries(
    members.flatMap((member) =>
      member.presence ? [[member.userId, member.presence]] : [],
    ),
  );
}

/** The avatar with an online dot; your own needs none. */
function MemberAvatar({
  member,
  presence,
  self,
}: {
  member: MemberRow;
  presence: Presence | undefined;
  self: boolean;
}) {
  const online = usePresenceOnline(presence);
  return <UserAvatar user={member} online={online && !self} />;
}

export function InviteMemberForm({
  organizationId,
  isOwner,
}: {
  organizationId: string;
  isOwner: boolean;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<OrgRole>("member");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const errorId = useId();

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const address = email.trim();
    if (!address) {
      setError("Enter an email address to invite.");
      emailRef.current?.focus();
      return;
    }
    setPending(true);
    setError(null);
    const { error } = await authClient.organization.inviteMember({
      organizationId,
      email: address,
      role,
    });
    setPending(false);
    if (error) {
      setError(error.message ?? "Could not send the invitation");
      emailRef.current?.focus();
      return;
    }
    toast.success("Invitation sent", {
      description: `An invite was emailed to ${address}.`,
    });
    setEmail("");
    router.refresh();
  }

  return (
    <form noValidate onSubmit={handleSubmit} className={settingsFormClass}>
      <FieldGroup className="gap-4">
        <AuthError id={errorId} message={error} />
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
          <Field className="flex-1">
            <FieldLabel htmlFor="invite-email">Email</FieldLabel>
            <Input
              id="invite-email"
              ref={emailRef}
              name="email"
              type="email"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="teammate@example.com"
              className={controlClass}
            />
          </Field>
          <Field className="sm:w-auto">
            <FieldLabel htmlFor="invite-role">Role</FieldLabel>
            <RoleSelect
              id="invite-role"
              value={role}
              onChange={setRole}
              allowOwner={isOwner}
            />
          </Field>
          <Button type="submit" className={controlClass} disabled={pending}>
            {pending ? <Spinner /> : <SendIcon data-icon="inline-start" />}
            Send invite
          </Button>
        </div>
      </FieldGroup>
    </form>
  );
}

export function InvitationList({
  invitations,
}: {
  invitations: { id: string; email: string; role: string; expiresAt: string }[];
}) {
  const f = useDateFormat();
  const inBrowser = useInBrowser();
  const router = useRouter();
  const [cancelling, setCancelling] = useState<{
    id: string;
    email: string;
  } | null>(null);

  if (invitations.length === 0) return null;

  async function cancel(invitation: { id: string; email: string }) {
    const { error } = await authClient.organization.cancelInvitation({
      invitationId: invitation.id,
    });
    if (error) return error.message ?? "Could not cancel the invitation";
    toast.success("Invitation cancelled", {
      description: `${invitation.email} can no longer use the invite.`,
    });
    router.refresh();
  }

  return (
    <>
      <ul className={settingsListClass}>
        {invitations.map((inv) => (
          <li
            key={inv.id}
            className="flex min-h-13 items-center gap-3 px-4 py-2.5"
          >
            <SettingsRowIcon icon={MailIcon} tone="warning" />
            <div className="min-w-0 flex-1">
              <p
                translate="no"
                className="truncate text-[0.9375rem] font-semibold"
              >
                {inv.email}
              </p>
              <p className="text-xs text-muted-foreground capitalize">
                {inv.role} · expires{" "}
                <span className="num">
                  {inBrowser
                    ? format(
                        new Date(inv.expiresAt),
                        `${f.dayMonth}, ${f.time}`,
                      )
                    : " "}
                </span>
              </p>
            </div>
            <StatusPill tone="warning" dot className="hidden sm:inline-flex">
              Pending
            </StatusPill>
            <Button
              variant="ghost"
              size="icon"
              className="size-10 shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive md:size-9"
              aria-label={`Cancel invitation for ${inv.email}`}
              onClick={() => setCancelling(inv)}
            >
              <XIcon />
            </Button>
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={cancelling !== null}
        onOpenChange={(open) => !open && setCancelling(null)}
        title="Cancel this invitation?"
        description={`${cancelling?.email ?? "They"} won't be able to join with it. You can send a new one.`}
        confirmLabel="Cancel invitation"
        cancelLabel="Keep it"
        onConfirm={async () => (cancelling ? cancel(cancelling) : undefined)}
      />
    </>
  );
}

export function OrgDangerZone({
  organizationId,
  name,
  isOwner,
}: {
  organizationId: string;
  name: string;
  isOwner: boolean;
}) {
  const router = useRouter();
  const [dialog, setDialog] = useState<"leave" | "delete" | null>(null);

  async function afterExit() {
    const { error } = await authClient.organization.setActive({
      organizationId: null,
    });
    if (error)
      toast.failed("Couldn't switch to your personal workspace", error);
    router.push("/app");
    router.refresh();
  }

  return (
    <SettingsSection
      danger
      title="Danger zone"
      description={
        isOwner
          ? "Deleting removes the organization, its members and invitations for good. Leaving or deleting can't be undone from here."
          : "You'll need a new invitation to come back."
      }
    >
      <SettingsCard>
        <SettingsActionRow
          icon={LogOutIcon}
          label="Leave organization"
          destructive
          onClick={() => setDialog("leave")}
        />
        {isOwner ? (
          <SettingsActionRow
            icon={Trash2Icon}
            label="Delete organization"
            destructive
            onClick={() => setDialog("delete")}
          />
        ) : null}
      </SettingsCard>
      <ConfirmDialog
        open={dialog === "leave"}
        onOpenChange={(open) => !open && setDialog(null)}
        title={`Leave ${name}?`}
        description="You'll lose access to everything shared in this organization."
        confirmLabel="Leave"
        onConfirm={async () => {
          const { error } = await authClient.organization.leave({
            organizationId,
          });
          if (error) return error.message ?? "Could not leave";
          toast.success(`Left ${name}`);
          await afterExit();
        }}
      />
      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={(open) => !open && setDialog(null)}
        title={`Delete ${name}?`}
        description="This can't be undone. Every member loses access."
        confirmLabel="Delete organization"
        onConfirm={async () => {
          const { error } = await authClient.organization.delete({
            organizationId,
          });
          if (error) return error.message ?? "Could not delete";
          toast.success(`Deleted ${name}`);
          await afterExit();
        }}
      />
    </SettingsSection>
  );
}
