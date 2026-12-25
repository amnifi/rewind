"use client";

import {
  BadgeCheckIcon,
  LaptopIcon,
  LogOutIcon,
  SmartphoneIcon,
  StickyNoteIcon,
  Trash2Icon,
  UploadIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useId, useRef, useState } from "react";
import { Ago } from "@/components/ago";
import { ChoiceSelect } from "@/components/app/choice-select";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { failureText, InlineError } from "@/components/app/inline-error";
import { UserAvatar } from "@/components/app/user-menu";
import { AuthError, PasswordInput } from "@/components/auth/auth-fields";
import { useGoogleError } from "@/components/auth/google-button";
import { GoogleMark } from "@/components/brand/google-mark";
import { StatusPill } from "@/components/brand/primitives";
import {
  SettingsActionRow,
  SettingsCard,
  SettingsRowIcon,
  settingsFormClass,
  settingsListClass,
} from "@/components/settings/settings-panels";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { identifyForAnalytics } from "@/lib/analytics-identify";
import { authClient } from "@/lib/auth-client";
import { AVATAR_MAX_BYTES } from "@/lib/avatars";
import { GENDER_LABELS, GENDERS, type Gender, isGender } from "@/lib/gender";
import { cn } from "@/lib/utils";

const controlClass = "h-10 md:h-9";

/** Uploads (or with `null`, removes) the avatar; resolves to the new image
 * URL and rejects with the server's message on failure. */
async function requestAvatar(file: File | null) {
  let body: FormData | undefined;
  if (file) {
    body = new FormData();
    body.append("file", file);
  }
  const response = await fetch("/api/profile/avatar", {
    method: file ? "POST" : "DELETE",
    body,
  }).catch(() => null);
  const result = (await response?.json().catch(() => null)) as {
    image?: string | null;
    message?: string;
  } | null;
  if (!response?.ok) {
    throw new Error(result?.message ?? "Could not update your photo");
  }
  return result?.image ?? null;
}

export function ProfileForm({
  user,
}: {
  user: { name: string; email: string; image?: string | null };
}) {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const [name, setName] = useState(user.name);
  const [image, setImage] = useState(user.image ?? null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<"save" | "upload" | "remove" | null>(
    null,
  );
  const dirty = name !== user.name;

  async function sendAvatar(file: File | null) {
    setPending(file ? "upload" : "remove");
    setError(null);
    const request = requestAvatar(file);
    if (file) {
      toast.promise(request, {
        loading: "Uploading photo…",
        success: "Photo updated",
        error: "Couldn't update your photo",
      });
    }
    try {
      setImage(await request);
      if (!file) toast.success("Photo removed");
      router.refresh();
    } catch (err) {
      setError(
        failureText(
          file ? "Couldn't update your photo" : "Couldn't remove your photo",
          err,
        ),
      );
    } finally {
      setPending(null);
    }
  }

  function handleFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Allow picking the same file again after an error.
    event.target.value = "";
    if (!file) return;
    if (file.size > AVATAR_MAX_BYTES) {
      setError("That image is too large. Choose one that's 2 MB or smaller.");
      return;
    }
    sendAvatar(file);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending !== null) return;
    // Nothing changed: stay put, no request.
    if (!dirty) return;
    if (!name.trim()) {
      setError("Enter your name.");
      nameRef.current?.focus();
      return;
    }
    setPending("save");
    setError(null);
    const { error } = await authClient.updateUser({ name: name.trim() });
    setPending(null);
    if (error) {
      setError(error.message ?? "Could not save your profile");
      nameRef.current?.focus();
      return;
    }
    toast.success("Profile saved");
    router.refresh();
  }

  return (
    <form noValidate onSubmit={handleSubmit} className={settingsFormClass}>
      <FieldGroup className="gap-4">
        <AuthError id={errorId} message={error} />
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-4">
            <span className="relative inline-flex shrink-0 rounded-full">
              <UserAvatar
                user={{ name: name || user.name, email: user.email, image }}
                className="size-16"
              />
              {pending === "upload" ? (
                <span className="absolute inset-0 flex items-center justify-center rounded-full bg-background/70">
                  <Spinner />
                </span>
              ) : null}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">
                {name || user.name}
              </p>
              <p className="text-xs text-muted-foreground">
                PNG, JPEG, WebP or GIF, up to 2 MB.
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <input
              ref={fileInput}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="sr-only"
              tabIndex={-1}
              aria-hidden="true"
              onChange={handleFile}
            />
            <Button
              type="button"
              variant="outline"
              className={cn(controlClass, "flex-1 sm:flex-none")}
              disabled={pending !== null}
              onClick={() => fileInput.current?.click()}
            >
              <UploadIcon data-icon="inline-start" />
              {image ? "Change photo" : "Upload photo"}
            </Button>
            {image ? (
              <Button
                type="button"
                variant="ghost"
                className={cn(
                  controlClass,
                  "text-muted-foreground hover:text-destructive",
                )}
                disabled={pending !== null}
                onClick={() => sendAvatar(null)}
              >
                {pending === "remove" && <Spinner />}
                Remove
              </Button>
            ) : null}
          </div>
        </div>
        <Field>
          <FieldLabel htmlFor="profile-name">Name</FieldLabel>
          <Input
            id="profile-name"
            ref={nameRef}
            name="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoComplete="name"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            className={controlClass}
            required
          />
        </Field>
        <div className="flex items-center justify-end gap-4">
          <Button
            type="submit"
            className={controlClass}
            disabled={pending !== null}
          >
            {pending === "save" && <Spinner />}
            Save name
          </Button>
        </div>
      </FieldGroup>
    </form>
  );
}

type GenderChoice = Gender | "unset";

const genderOptions: { value: GenderChoice; label: string }[] = [
  ...GENDERS.map((value) => ({ value, label: GENDER_LABELS[value] })),
  { value: "unset", label: "Prefer not to say" },
];

/** Gender, saved as soon as it's picked; "Prefer not to say" clears it. */
export function GenderForm({ gender }: { gender: string | null | undefined }) {
  const router = useRouter();
  const [value, setValue] = useState<GenderChoice>(
    isGender(gender) ? gender : "unset",
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function change(next: GenderChoice) {
    if (next === value || pending) return;
    const previous = value;
    setValue(next);
    setPending(true);
    setError(null);
    const { error } = await authClient.updateUser({
      gender: next === "unset" ? null : next,
    });
    setPending(false);
    if (error) {
      setValue(previous);
      setError(error.message ?? "Couldn't save your gender");
      return;
    }
    toast.success("Saved");
    router.refresh();
  }

  return (
    <div className={settingsFormClass}>
      <Field>
        <FieldLabel htmlFor="profile-gender">Gender</FieldLabel>
        <div className="flex items-center gap-3">
          <ChoiceSelect
            id="profile-gender"
            value={value}
            onChange={change}
            options={genderOptions}
            disabled={pending}
            className={cn(controlClass, "sm:max-w-64")}
          />
          {pending ? <Spinner /> : null}
        </div>
      </Field>
      <InlineError message={error} />
    </div>
  );
}

export function EmailForm({
  email,
  verified,
}: {
  email: string;
  verified: boolean;
}) {
  const emailRef = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const [newEmail, setNewEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<"change" | "verify" | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending !== null) return;
    const address = newEmail.trim();
    if (!address) {
      setError("Enter the new email address.");
      emailRef.current?.focus();
      return;
    }
    setPending("change");
    setError(null);
    const { error } = await authClient.changeEmail({
      newEmail: address,
      callbackURL: "/app/settings/account",
    });
    setPending(null);
    if (error) {
      setError(error.message ?? "Could not start the email change");
      emailRef.current?.focus();
      return;
    }
    toast.info("Check your inbox", {
      description: `Confirm the change to ${address}. Your email stays the same until then.`,
    });
    setNewEmail("");
  }

  async function sendVerification() {
    setPending("verify");
    setError(null);
    const { error } = await authClient.sendVerificationEmail({
      email,
      callbackURL: "/app/settings/account",
    });
    setPending(null);
    if (error) {
      setError(error.message ?? "Could not send the email");
      return;
    }
    toast.success("Verification link sent", {
      description: `A link was sent to ${email}.`,
    });
  }

  return (
    <form noValidate onSubmit={handleSubmit} className={settingsFormClass}>
      <FieldGroup className="gap-4">
        <AuthError id={errorId} message={error} />
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <p
            translate="no"
            className="min-w-0 flex-1 truncate text-sm font-semibold"
          >
            {email}
          </p>
          {verified ? (
            <StatusPill
              tone="success"
              icon={BadgeCheckIcon}
              className="self-start"
            >
              Verified
            </StatusPill>
          ) : (
            <div className="flex items-center gap-2">
              <StatusPill tone="warning" dot>
                Not verified
              </StatusPill>
              <Button
                type="button"
                variant="outline"
                className={controlClass}
                disabled={pending !== null}
                onClick={sendVerification}
              >
                {pending === "verify" && <Spinner />}
                Send link
              </Button>
            </div>
          )}
        </div>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
          <Field className="flex-1">
            <FieldLabel htmlFor="profile-new-email">New email</FieldLabel>
            <Input
              id="profile-new-email"
              ref={emailRef}
              name="email"
              type="email"
              value={newEmail}
              onChange={(event) => setNewEmail(event.target.value)}
              autoComplete="email"
              spellCheck={false}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
              placeholder="you@example.com"
              className={controlClass}
            />
          </Field>
          <Button
            type="submit"
            className={controlClass}
            disabled={pending !== null}
          >
            {pending === "change" && <Spinner />}
            Change email
          </Button>
        </div>
      </FieldGroup>
    </form>
  );
}

export function PasswordForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [revokeOthers, setRevokeOthers] = useState(true);
  const [pending, setPending] = useState(false);
  const errorId = useId();

  function focusField(form: HTMLFormElement, field: string) {
    const element = form.elements.namedItem(field);
    if (element instanceof HTMLInputElement) element.focus();
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const newPassword = String(form.get("newPassword"));
    setError(null);
    if (newPassword !== String(form.get("confirmPassword"))) {
      setError("The new passwords don't match.");
      focusField(formElement, "confirmPassword");
      return;
    }
    setPending(true);
    const { error } = await authClient.changePassword({
      currentPassword: String(form.get("currentPassword")),
      newPassword,
      revokeOtherSessions: revokeOthers,
    });
    setPending(false);
    if (error) {
      setError(error.message ?? "Could not change your password");
      focusField(formElement, "currentPassword");
      return;
    }
    formElement.reset();
    toast.success("Password changed", {
      description: revokeOthers ? "Other devices were signed out." : undefined,
    });
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className={settingsFormClass}>
      <FieldGroup className="gap-4">
        <AuthError id={errorId} message={error} />
        <Field>
          <FieldLabel htmlFor="current-password">Current password</FieldLabel>
          <PasswordInput
            id="current-password"
            name="currentPassword"
            autoComplete="current-password"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            required
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="new-password">New password</FieldLabel>
            <PasswordInput
              id="new-password"
              name="newPassword"
              autoComplete="new-password"
              aria-describedby={error ? errorId : undefined}
              minLength={8}
              required
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="confirm-password">
              Confirm new password
            </FieldLabel>
            <PasswordInput
              id="confirm-password"
              name="confirmPassword"
              autoComplete="new-password"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
              minLength={8}
              required
            />
          </Field>
        </div>
        <Field orientation="horizontal" className="items-center">
          <Checkbox
            id="revoke-others"
            checked={revokeOthers}
            onCheckedChange={(checked) => setRevokeOthers(checked === true)}
          />
          <FieldLabel htmlFor="revoke-others" className="font-normal">
            Sign out of other devices
          </FieldLabel>
        </Field>
        <div className="flex items-center justify-end gap-4">
          <Button type="submit" className={controlClass} disabled={pending}>
            {pending && <Spinner />}
            Change password
          </Button>
        </div>
      </FieldGroup>
    </form>
  );
}

type SessionRow = {
  id: string;
  token: string;
  userAgent: string | null;
  ipAddress: string | null;
  createdAt: string;
  updatedAt: string;
};

/** Rough "Browser on OS" label; good enough to recognise your own devices. */
function describeAgent(userAgent: string | null) {
  if (!userAgent) return { label: "Unknown device", mobile: false };
  const browser =
    [
      ["Edg/", "Edge"],
      ["OPR/", "Opera"],
      ["Firefox/", "Firefox"],
      ["Chrome/", "Chrome"],
      ["Safari/", "Safari"],
    ].find(([needle]) => userAgent.includes(needle))?.[1] ?? "Browser";
  const os =
    [
      ["iPhone", "iPhone"],
      ["iPad", "iPad"],
      ["Android", "Android"],
      ["Mac OS X", "macOS"],
      ["Windows", "Windows"],
      ["CrOS", "ChromeOS"],
      ["Linux", "Linux"],
    ].find(([needle]) => userAgent.includes(needle))?.[1] ?? null;
  return {
    label: os ? `${browser} on ${os}` : browser,
    mobile: /Mobile|iPhone|Android/.test(userAgent),
  };
}

export function SessionList({
  currentToken,
  sessions,
}: {
  currentToken: string;
  sessions: SessionRow[];
}) {
  const router = useRouter();
  const [confirmAll, setConfirmAll] = useState(false);
  const [confirmOne, setConfirmOne] = useState<{
    token: string;
    label: string;
  } | null>(null);
  const others = sessions.filter((s) => s.token !== currentToken);
  // Current device first, then most recently active.
  const ordered = [
    ...sessions.filter((s) => s.token === currentToken),
    ...others.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
  ];

  async function revoke(token: string, label: string) {
    const { error } = await authClient.revokeSession({ token });
    if (error) return error.message ?? "Could not sign out that device";
    toast.success(`Signed out ${label}`);
    router.refresh();
  }

  return (
    <>
      <ul className={settingsListClass}>
        {ordered.map((s) => {
          const current = s.token === currentToken;
          const agent = describeAgent(s.userAgent);
          const Icon = agent.mobile ? SmartphoneIcon : LaptopIcon;
          return (
            <li
              key={s.id}
              className="flex min-h-13 items-center gap-3 px-4 py-2.5"
            >
              <SettingsRowIcon
                icon={Icon}
                tone={current ? "success" : "indigo"}
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-[0.9375rem] font-semibold">
                    {agent.label}
                  </p>
                  {current ? (
                    <StatusPill tone="success" dot>
                      This device
                    </StatusPill>
                  ) : null}
                </div>
                <p className="truncate text-xs text-muted-foreground">
                  {s.ipAddress ? (
                    <>
                      <span translate="no">{s.ipAddress}</span> ·{" "}
                    </>
                  ) : null}
                  active <Ago iso={s.updatedAt} />
                </p>
              </div>
              {current ? null : (
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-10 shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive md:size-9"
                  aria-label={`Sign out ${agent.label}`}
                  onClick={() =>
                    setConfirmOne({ token: s.token, label: agent.label })
                  }
                >
                  <LogOutIcon />
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      {others.length > 0 ? (
        <SettingsCard>
          <SettingsActionRow
            icon={LogOutIcon}
            label="Sign out other devices"
            destructive
            onClick={() => setConfirmAll(true)}
          />
        </SettingsCard>
      ) : null}
      <ConfirmDialog
        open={confirmOne !== null}
        onOpenChange={(open) => !open && setConfirmOne(null)}
        title="Sign out this device?"
        description={`${confirmOne?.label ?? "It"} will need to sign in again.`}
        confirmLabel="Sign out"
        onConfirm={async () =>
          confirmOne ? revoke(confirmOne.token, confirmOne.label) : undefined
        }
      />
      <ConfirmDialog
        open={confirmAll}
        onOpenChange={setConfirmAll}
        title="Sign out other devices?"
        description={`${others.length} other ${others.length === 1 ? "session" : "sessions"} will be signed out. This device stays signed in.`}
        confirmLabel="Sign out"
        onConfirm={async () => {
          const { error } = await authClient.revokeOtherSessions();
          if (error) return error.message ?? "Could not sign out devices";
          toast.success("Signed out other devices");
          router.refresh();
        }}
      />
    </>
  );
}

type LinkedAccount = { id: string } | null;

/** One sign-in provider as a white card row with Connect / Disconnect. */
function AccountRow({
  name,
  icon,
  account,
  canDisconnect,
  connectedText,
  requiredText,
  idleText,
  onConnect,
  onDisconnected,
}: {
  name: string;
  icon: React.ReactNode;
  account: LinkedAccount;
  canDisconnect: boolean;
  connectedText: string;
  requiredText: string;
  idleText: string;
  /** Starts the link; resolves to an error (or null while redirecting). */
  onConnect: () => Promise<unknown>;
  onDisconnected: () => void;
}) {
  const [pending, setPending] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function connect() {
    setPending(true);
    setError(null);
    const failure = await onConnect();
    // On success the browser is already on its way to the provider.
    if (failure) {
      setError(failureText(`Couldn't connect ${name}`, failure));
      setPending(false);
    }
  }

  return (
    <>
      <div className="flex min-h-13 items-center gap-3 px-4 py-2.5">
        <span className="grid size-7.5 shrink-0 place-items-center rounded-[0.625rem] bg-background ring-1 ring-foreground/7 ring-inset">
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[0.9375rem] font-semibold">{name}</p>
            {account ? (
              <StatusPill tone="success" dot>
                Connected
              </StatusPill>
            ) : null}
          </div>
          <p className="text-xs text-muted-foreground">
            {account
              ? canDisconnect
                ? connectedText
                : requiredText
              : idleText}
          </p>
          <InlineError message={error} className="mt-1" />
        </div>
        {account ? (
          canDisconnect ? (
            <Button
              variant="outline"
              className={cn(controlClass, "shrink-0")}
              onClick={() => setConfirm(true)}
            >
              Disconnect
            </Button>
          ) : null
        ) : (
          <Button
            variant="outline"
            className={cn(controlClass, "shrink-0")}
            disabled={pending}
            onClick={connect}
          >
            {pending ? <Spinner /> : null}
            Connect
          </Button>
        )}
      </div>
      {account ? (
        <ConfirmDialog
          open={confirm}
          onOpenChange={setConfirm}
          title={`Disconnect ${name}?`}
          description={`You won't be able to sign in with ${name} until you connect it again.`}
          confirmLabel="Disconnect"
          onConfirm={async () => {
            const { error } = await authClient.unlinkAccount({
              accountId: account.id,
            });
            // Unlinking asks for a sign-in from the last day.
            if (error?.code === "SESSION_NOT_FRESH") {
              return "For your security, sign out and back in, then try again.";
            }
            if (error) return error.message ?? `Could not disconnect ${name}`;
            toast.success(`${name} disconnected`);
            onDisconnected();
          }}
        />
      ) : null}
    </>
  );
}

export function ConnectedAccounts({
  google,
  notes,
  canDisconnect,
}: {
  /** Google's row: null when not configured and not linked. `account` is the
   * linked Better Auth row, or null. */
  google: { account: LinkedAccount } | null;
  /** Notes' row, same shape; null hides it (Notes isn't configured). */
  notes: { account: LinkedAccount } | null;
  /** False when a provider is the only way into this account. */
  canDisconnect: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  useGoogleError(
    useCallback(
      (message: string) =>
        setError(failureText("Couldn't connect the account", message)),
      [],
    ),
  );
  const refresh = () => router.refresh();

  return (
    <>
      <SettingsCard>
        {google ? (
          <AccountRow
            name="Google"
            icon={<GoogleMark className="size-4" />}
            account={google.account}
            canDisconnect={canDisconnect}
            connectedText="You can sign in with Google."
            requiredText="Google is how you sign in, so it stays connected."
            idleText="Sign in with your Google account as well."
            onConnect={async () =>
              (
                await authClient.linkSocial({
                  provider: "google",
                  callbackURL: "/app/settings/account",
                  errorCallbackURL: "/app/settings/account",
                })
              ).error
            }
            onDisconnected={refresh}
          />
        ) : null}
        {notes ? (
          <AccountRow
            name="Notes"
            icon={<StickyNoteIcon className="size-4" />}
            account={notes.account}
            canDisconnect={canDisconnect}
            connectedText="You can sign in with Notes, and notes you link to reminders show their titles."
            requiredText="Notes is how you sign in, so it stays connected."
            idleText="Sign in with Notes, and show titles of notes linked to reminders."
            onConnect={async () =>
              (
                await authClient.linkSocial({
                  provider: "notes",
                  callbackURL: "/app/settings/account",
                  errorCallbackURL: "/app/settings/account",
                })
              ).error
            }
            onDisconnected={refresh}
          />
        ) : null}
      </SettingsCard>
      <InlineError message={error} />
    </>
  );
}

export function DeleteAccount({ hasPassword }: { hasPassword: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");

  return (
    <>
      <SettingsCard>
        <SettingsActionRow
          icon={Trash2Icon}
          label="Delete account"
          destructive
          onClick={() => setOpen(true)}
        />
      </SettingsCard>
      <ConfirmDialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setPassword("");
        }}
        title="Delete your account?"
        description={
          hasPassword
            ? "This can't be undone. Enter your password to confirm."
            : "This can't be undone."
        }
        confirmLabel="Delete account"
        onConfirm={async () => {
          const { error } = await authClient.deleteUser(
            hasPassword ? { password } : {},
          );
          if (error) return error.message ?? "Could not delete your account";
          identifyForAnalytics(null);
          toast.success("Account deleted");
          router.replace("/login");
          router.refresh();
        }}
      >
        {hasPassword ? (
          <PasswordInput
            aria-label="Password"
            name="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        ) : null}
      </ConfirmDialog>
    </>
  );
}
