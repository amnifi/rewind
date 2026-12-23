"use client";

import { CopyIcon, KeyRoundIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import {
  createApiKeyAction,
  revokeApiKeyAction,
} from "@/app/app/(settings)/settings/account/api-key-actions";
import { Ago, useInBrowser } from "@/components/ago";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { InlineError } from "@/components/app/inline-error";
import { StatusPill } from "@/components/brand/primitives";
import {
  SettingsActionRow,
  SettingsRowIcon,
  settingsListClass,
} from "@/components/settings/settings-panels";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { useFinePointer } from "@/hooks/use-fine-pointer";
import type { ApiKeyAccess, ApiKeyLifetime, ApiKeyRow } from "@/lib/api-keys";

const LIFETIMES = [
  { value: "30", label: "30 days", days: 30 },
  { value: "90", label: "90 days", days: 90 },
  { value: "365", label: "A year", days: 365 },
  { value: "never", label: "Never", days: null },
] as const;

type Lifetime = (typeof LIFETIMES)[number]["value"];

const daysOf = (value: Lifetime): ApiKeyLifetime =>
  LIFETIMES.find((option) => option.value === value)?.days ?? null;

/** "Read and write · rewind_a1b2… · created 3 days ago · never expires" */
function Detail({ apiKey: key }: { apiKey: ApiKeyRow }) {
  return (
    <>
      {key.access === "write" ? "Read and write" : "Read only"}
      {key.start ? ` · ${key.start}…` : ""} · created{" "}
      <Ago iso={key.createdAt} /> ·{" "}
      {key.expiresAt ? (
        <>
          expires <Ago iso={key.expiresAt} />
        </>
      ) : (
        "never expires"
      )}
      {key.lastUsedAt ? (
        <>
          {" "}
          · used <Ago iso={key.lastUsedAt} />
        </>
      ) : null}
    </>
  );
}

// Compared against the clock, so only evaluated in the browser.
const expired = (key: ApiKeyRow) =>
  key.expiresAt !== null && new Date(key.expiresAt) <= new Date();

/**
 * Personal API keys: a key goes in the `x-api-key` header of a request to
 * the MCP address, for scripts and clients that can't open a browser to
 * sign in. The key itself is shown once, right after it's made.
 */
export function ApiKeys({ keys, max }: { keys: ApiKeyRow[]; max: number }) {
  const router = useRouter();
  const inBrowser = useInBrowser();
  const finePointer = useFinePointer();
  const nameRef = useRef<HTMLInputElement>(null);
  const nameId = useId();
  const errorId = useId();
  const accessId = useId();
  const lifetimeId = useId();
  const [form, setForm] = useState<{
    open: boolean;
    name: string;
    access: ApiKeyAccess;
    lifetime: Lifetime;
  }>({ open: false, name: "", access: "write", lifetime: "90" });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<{ name: string; key: string } | null>(null);
  const [confirm, setConfirm] = useState<ApiKeyRow | null>(null);
  const full = keys.length >= max;

  async function create(event?: React.FormEvent) {
    event?.preventDefault();
    if (pending) return;
    if (!form.name.trim()) {
      setError("Enter a name for the key.");
      nameRef.current?.focus();
      return;
    }
    setPending(true);
    setError(null);
    const result = await createApiKeyAction({
      name: form.name,
      access: form.access,
      expiresInDays: daysOf(form.lifetime),
    });
    setPending(false);
    if ("error" in result) {
      setError(result.error);
      nameRef.current?.focus();
      return;
    }
    setForm({ open: false, name: "", access: "write", lifetime: "90" });
    setMade({ name: result.row.name, key: result.key });
    router.refresh();
  }

  async function revoke(key: ApiKeyRow) {
    const result = await revokeApiKeyAction(key.id);
    if ("error" in result) return result.error;
    toast.success(`Revoked ${key.name}`);
    router.refresh();
    return undefined;
  }

  return (
    <>
      <ul className={settingsListClass}>
        {keys.map((key) => (
          <li
            key={key.id}
            className="flex min-h-13 items-center gap-3 px-4 py-2.5"
          >
            <SettingsRowIcon icon={KeyRoundIcon} tone="info" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="truncate text-[0.9375rem] font-semibold">
                  {key.name}
                </p>
                {inBrowser && expired(key) ? (
                  <StatusPill tone="warning" dot>
                    Expired
                  </StatusPill>
                ) : null}
              </div>
              <p className="truncate text-xs text-muted-foreground">
                <Detail apiKey={key} />
              </p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="size-10 shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive md:size-9"
              aria-label={`Revoke ${key.name}`}
              onClick={() => setConfirm(key)}
            >
              <Trash2Icon />
            </Button>
          </li>
        ))}
        <li>
          <SettingsActionRow
            icon={PlusIcon}
            label="New key"
            disabled={full}
            onClick={() => setForm((f) => ({ ...f, open: true }))}
          />
        </li>
      </ul>
      <p className="px-4 text-[0.8125rem]/snug text-muted-foreground">
        {full ? <>You're at {max} keys. Revoke one to make another. </> : null}
        {keys.length ? (
          <>
            Send a key as the <code translate="no">x-api-key</code> header on
            requests to the MCP address.
          </>
        ) : (
          <>
            No keys yet. A key signs scripts and MCP clients in without a
            browser: send it as the <code translate="no">x-api-key</code> header
            to the MCP address.
          </>
        )}
      </p>

      <Dialog
        open={form.open}
        onOpenChange={(open) => {
          setError(null);
          setForm((f) => ({ ...f, open }));
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New API key</DialogTitle>
            <DialogDescription>
              The key is shown once, right after it's made.
            </DialogDescription>
          </DialogHeader>
          <form className="contents" noValidate onSubmit={create}>
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <Label htmlFor={nameId}>Name</Label>
                <Input
                  id={nameId}
                  ref={nameRef}
                  name="key-name"
                  autoComplete="off"
                  autoFocus={finePointer}
                  maxLength={60}
                  placeholder="Laptop script…"
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? errorId : undefined}
                  value={form.name}
                  onChange={(event) =>
                    setForm((f) => ({ ...f, name: event.target.value }))
                  }
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor={accessId}>Access</Label>
                <NativeSelect
                  className="w-full [&_select]:h-10 [&_select]:text-base md:[&_select]:h-9 md:[&_select]:text-sm"
                  id={accessId}
                  name="access"
                  value={form.access}
                  onChange={(event) =>
                    setForm((f) => ({
                      ...f,
                      access: event.target.value as ApiKeyAccess,
                    }))
                  }
                >
                  <NativeSelectOption value="write">
                    Read and write
                  </NativeSelectOption>
                  <NativeSelectOption value="read">
                    Read only
                  </NativeSelectOption>
                </NativeSelect>
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor={lifetimeId}>Expires</Label>
                <NativeSelect
                  className="w-full [&_select]:h-10 [&_select]:text-base md:[&_select]:h-9 md:[&_select]:text-sm"
                  id={lifetimeId}
                  name="lifetime"
                  value={form.lifetime}
                  onChange={(event) =>
                    setForm((f) => ({
                      ...f,
                      lifetime: event.target.value as Lifetime,
                    }))
                  }
                >
                  {LIFETIMES.map((option) => (
                    <NativeSelectOption key={option.value} value={option.value}>
                      {option.label}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
              <div id={errorId}>
                <InlineError message={error} />
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setForm((f) => ({ ...f, open: false }))}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? <Spinner /> : null}
                Make key
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Only Done closes this: Esc, an outside tap or a swipe would lose the
          only view of the key. */}
      <Dialog open={made !== null} onOpenChange={() => {}}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>{made?.name} is ready</DialogTitle>
            <DialogDescription>
              Copy it now: it isn't shown again, and only its hash is kept.
            </DialogDescription>
          </DialogHeader>
          <code className="rounded-xl bg-muted px-3 py-2.5 text-sm font-semibold break-all select-all">
            {made?.key}
          </code>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                if (made) void toast.copied(made.key, "API key copied");
              }}
            >
              <CopyIcon />
              Copy
            </Button>
            <Button onClick={() => setMade(null)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open) setConfirm(null);
        }}
        title={`Revoke ${confirm?.name ?? "this key"}?`}
        description="Anything still using this key stops working at once. This can't be undone."
        confirmLabel="Revoke"
        onConfirm={() =>
          confirm ? revoke(confirm) : Promise.resolve(undefined)
        }
      />
    </>
  );
}
