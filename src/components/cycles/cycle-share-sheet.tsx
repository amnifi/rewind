"use client";

import { BellIcon, LogOutIcon, Trash2Icon, UserPlusIcon } from "lucide-react";
import Link from "next/link";
import { useId, useRef, useState } from "react";
import {
  removeCycleShareAction,
  setCycleShareMutedAction,
  shareCycleAction,
  updateCycleShareAction,
} from "@/app/app/cycle/actions";
import { ChoiceSelect } from "@/components/app/choice-select";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { InlineError } from "@/components/app/inline-error";
import { SidePanel } from "@/components/app/side-panel";
import { UserAvatar } from "@/components/app/user-menu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import type { CycleAccess, CycleShare, SharedCycle } from "@/lib/cycle-types";
import { ACCESS_LABELS } from "./cycle-format";

const accessOptions: { value: CycleAccess; label: string }[] = [
  { value: "view", label: ACCESS_LABELS.view },
  { value: "edit", label: ACCESS_LABELS.edit },
];

const controlClass = "h-10 md:h-9";

/**
 * Owner-only sharing sheet opened from Cycle Home. Lets the user share their
 * cycle with existing Rewind accounts, change or revoke access, and leave
 * cycles others have shared with them.
 */
export function CycleShareSheet({
  open,
  onOpenChange,
  initialShares,
  initialSharedWithMe,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialShares: CycleShare[];
  initialSharedWithMe: SharedCycle[];
}) {
  const [shares, setShares] = useState<CycleShare[]>(initialShares);
  const [seenShares, setSeenShares] = useState(initialShares);
  const [sharedWithMe, setSharedWithMe] =
    useState<SharedCycle[]>(initialSharedWithMe);
  const [seenSharedWithMe, setSeenSharedWithMe] = useState(initialSharedWithMe);

  // Sync local lists whenever fresh server props arrive after refresh().
  if (initialShares !== seenShares) {
    setSeenShares(initialShares);
    setShares(initialShares);
  }
  if (initialSharedWithMe !== seenSharedWithMe) {
    setSeenSharedWithMe(initialSharedWithMe);
    setSharedWithMe(initialSharedWithMe);
  }

  const [email, setEmail] = useState("");
  const [access, setAccess] = useState<CycleAccess>("view");
  const [notify, setNotify] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyIds, setBusyIds] = useState<Set<string>>(() => new Set());
  const [rowFailure, setRowFailure] = useState<{
    id: string;
    message: string;
  } | null>(null);
  const [removing, setRemoving] = useState<CycleShare | null>(null);
  const [leaving, setLeaving] = useState<SharedCycle | null>(null);

  const emailRef = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const notifyFieldId = useId();
  const notifyHintId = useId();

  const hasNotifyingShared = sharedWithMe.some((item) => item.notify);

  function setRowBusy(id: string, busy: boolean) {
    setBusyIds((prev) => {
      const next = new Set(prev);
      if (busy) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  async function handleShare(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const address = email.trim();
    if (!address) {
      setError("Enter an email address to share with.");
      emailRef.current?.focus();
      return;
    }

    setPending(true);
    setError(null);
    try {
      const result = await shareCycleAction(address, access, notify);
      if ("error" in result) {
        setError(result.error);
        emailRef.current?.focus();
        return;
      }

      const nextShare = result.share;
      setShares((prev) => {
        const exists = prev.some((item) => item.id === nextShare.id);
        return exists
          ? prev.map((item) => (item.id === nextShare.id ? nextShare : item))
          : [nextShare, ...prev];
      });
      setEmail("");
      setNotify(true);
      toast.success(`Shared with ${nextShare.person.name}`);
    } catch {
      setError("Couldn't share right now. Try again.");
      emailRef.current?.focus();
    } finally {
      setPending(false);
    }
  }

  async function handleChangeAccess(
    share: CycleShare,
    nextAccess: CycleAccess,
  ) {
    if (nextAccess === share.access) return;
    setRowBusy(share.id, true);
    setRowFailure((curr) => (curr?.id === share.id ? null : curr));
    try {
      const result = await updateCycleShareAction(share.id, {
        access: nextAccess,
      });
      if ("error" in result) {
        setRowFailure({ id: share.id, message: result.error });
        return;
      }
      setShares((prev) =>
        prev.map((item) => (item.id === share.id ? result.share : item)),
      );
      toast.success(
        `${share.person.name} set to ${ACCESS_LABELS[nextAccess].toLowerCase()}`,
      );
    } catch {
      setRowFailure({
        id: share.id,
        message: "Couldn't update access. Try again.",
      });
    } finally {
      setRowBusy(share.id, false);
    }
  }

  async function handleToggleNotify(share: CycleShare, nextNotify: boolean) {
    if (nextNotify === share.notify) return;
    const previousNotify = share.notify;
    setRowBusy(share.id, true);
    setRowFailure((curr) => (curr?.id === share.id ? null : curr));
    setShares((prev) =>
      prev.map((item) =>
        item.id === share.id ? { ...item, notify: nextNotify } : item,
      ),
    );
    try {
      const result = await updateCycleShareAction(share.id, {
        notify: nextNotify,
      });
      if ("error" in result) {
        setShares((prev) =>
          prev.map((item) =>
            item.id === share.id ? { ...item, notify: previousNotify } : item,
          ),
        );
        setRowFailure({ id: share.id, message: result.error });
        return;
      }
      setShares((prev) =>
        prev.map((item) => (item.id === share.id ? result.share : item)),
      );
    } catch {
      setShares((prev) =>
        prev.map((item) =>
          item.id === share.id ? { ...item, notify: previousNotify } : item,
        ),
      );
      setRowFailure({
        id: share.id,
        message: "Couldn't update notifications. Try again.",
      });
    } finally {
      setRowBusy(share.id, false);
    }
  }

  async function handleToggleMuted(item: SharedCycle, nextMuted: boolean) {
    if (nextMuted === item.muted) return;
    const previousMuted = item.muted;
    setRowBusy(item.id, true);
    setRowFailure((curr) => (curr?.id === item.id ? null : curr));
    setSharedWithMe((prev) =>
      prev.map((entry) =>
        entry.id === item.id ? { ...entry, muted: nextMuted } : entry,
      ),
    );
    try {
      const result = await setCycleShareMutedAction(item.id, nextMuted);
      if ("error" in result) {
        setSharedWithMe((prev) =>
          prev.map((entry) =>
            entry.id === item.id ? { ...entry, muted: previousMuted } : entry,
          ),
        );
        setRowFailure({ id: item.id, message: result.error });
        return;
      }
      setSharedWithMe((prev) =>
        prev.map((entry) => (entry.id === item.id ? result.share : entry)),
      );
    } catch {
      setSharedWithMe((prev) =>
        prev.map((entry) =>
          entry.id === item.id ? { ...entry, muted: previousMuted } : entry,
        ),
      );
      setRowFailure({
        id: item.id,
        message: "Couldn't update notifications. Try again.",
      });
    } finally {
      setRowBusy(item.id, false);
    }
  }

  return (
    <>
      <SidePanel
        open={open}
        onOpenChange={(next) => {
          if (!next) {
            setError(null);
            setRowFailure(null);
          }
          onOpenChange(next);
        }}
        eyebrow="Cycle"
        title="Share your cycle"
        description="Share your cycle data with existing Rewind accounts or leave cycles shared with you."
        className="hue-cycle"
      >
        <div className="flex flex-col gap-6 pt-1">
          <p className="text-sm/relaxed text-muted-foreground">
            People you share with can see all your cycle data, including
            symptoms, mood and notes. Those who can edit can also log and delete
            periods.
          </p>

          {/* Add person form */}
          <form
            noValidate
            onSubmit={handleShare}
            className="flex flex-col gap-3.5 rounded-3xl bg-muted p-4"
          >
            <div className="space-y-1.5">
              <Label
                htmlFor="cycle-share-email"
                className="text-xs font-extrabold tracking-wide text-muted-foreground uppercase"
              >
                Email address
              </Label>
              <Input
                id="cycle-share-email"
                ref={emailRef}
                name="email"
                type="email"
                autoComplete="off"
                spellCheck={false}
                placeholder="partner@example.com"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  if (error) setError(null);
                }}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? errorId : undefined}
                className="h-10 bg-background text-base md:h-9 md:text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="cycle-share-access"
                className="text-xs font-extrabold tracking-wide text-muted-foreground uppercase"
              >
                Access
              </Label>
              <ChoiceSelect<CycleAccess>
                id="cycle-share-access"
                aria-label="Access level"
                value={access}
                onChange={setAccess}
                options={accessOptions}
              />
            </div>

            <div className="flex min-h-10 items-start justify-between gap-3 pt-0.5">
              <div className="min-w-0 flex-1 space-y-0.5">
                <Label
                  htmlFor={notifyFieldId}
                  className="cursor-pointer text-sm/snug font-semibold text-foreground"
                >
                  Notify when a period starts or ends
                </Label>
                <p
                  id={notifyHintId}
                  className="text-xs/relaxed text-muted-foreground"
                >
                  They get a push notification when a period start or end is
                  logged.
                </p>
              </div>
              <Switch
                id={notifyFieldId}
                checked={notify}
                onCheckedChange={setNotify}
                aria-describedby={notifyHintId}
                className="mt-0.5 shrink-0"
              />
            </div>

            <Button
              type="submit"
              disabled={pending}
              className="h-12 w-full md:h-10"
            >
              {pending ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <UserPlusIcon data-icon="inline-start" aria-hidden="true" />
              )}
              Share
            </Button>

            {error ? (
              <div id={errorId}>
                <InlineError message={error} />
              </div>
            ) : null}
          </form>

          {/* People with access */}
          <section
            aria-labelledby="cycle-sharing-list-heading"
            className="space-y-2.5"
          >
            <h3
              id="cycle-sharing-list-heading"
              className="text-xs font-extrabold tracking-wide text-muted-foreground uppercase"
            >
              People with access{shares.length > 0 ? ` (${shares.length})` : ""}
            </h3>

            {shares.length === 0 ? (
              <p className="rounded-3xl border border-dashed px-4 py-4 text-sm text-muted-foreground">
                Only you can see your cycle data right now.
              </p>
            ) : (
              <ul className="divide-y divide-foreground/7 overflow-hidden rounded-3xl bg-muted">
                {shares.map((share) => {
                  const isBusy = busyIds.has(share.id);
                  const notifySwitchId = `cycle-share-notify-${share.id}`;
                  const mutedNoteId = `cycle-share-muted-${share.id}`;
                  const showMuted = share.notify && share.muted;

                  return (
                    <li
                      key={share.id}
                      className="flex flex-col gap-2.5 p-3.5 sm:px-4"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <UserAvatar
                          user={share.person}
                          className="size-9 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-foreground">
                            {share.person.name}
                          </p>
                          <p
                            translate="no"
                            className="truncate text-xs text-muted-foreground"
                          >
                            {share.person.email}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="min-w-0 flex-1">
                          <ChoiceSelect<CycleAccess>
                            aria-label={`Access for ${share.person.name}`}
                            value={share.access}
                            disabled={isBusy}
                            onChange={(nextAccess) =>
                              void handleChangeAccess(share, nextAccess)
                            }
                            options={accessOptions}
                          />
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-10 shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive md:size-9"
                          aria-label={`Remove ${share.person.name}`}
                          title="Remove access"
                          onClick={() => setRemoving(share)}
                        >
                          <Trash2Icon aria-hidden="true" className="size-4" />
                        </Button>
                      </div>

                      <div className="flex min-h-10 items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <Label
                            htmlFor={notifySwitchId}
                            className="flex min-w-0 cursor-pointer items-center gap-2 text-xs font-semibold text-foreground"
                          >
                            <BellIcon
                              aria-hidden="true"
                              className="size-4 shrink-0 text-muted-foreground"
                            />
                            <span className="truncate">
                              Period notifications
                            </span>
                          </Label>
                          {showMuted ? (
                            <p
                              id={mutedNoteId}
                              className="mt-0.5 pl-6 text-xs text-muted-foreground"
                            >
                              Muted by them
                            </p>
                          ) : null}
                        </div>
                        <Switch
                          id={notifySwitchId}
                          aria-label={`Notify ${share.person.name}`}
                          aria-describedby={showMuted ? mutedNoteId : undefined}
                          checked={share.notify}
                          disabled={isBusy}
                          onCheckedChange={(nextNotify) =>
                            void handleToggleNotify(share, nextNotify)
                          }
                        />
                      </div>

                      {rowFailure?.id === share.id ? (
                        <InlineError message={rowFailure.message} />
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Shared with you */}
          <section
            aria-labelledby="cycle-shared-with-you-heading"
            className="space-y-2.5"
          >
            <h3
              id="cycle-shared-with-you-heading"
              className="text-xs font-extrabold tracking-wide text-muted-foreground uppercase"
            >
              Shared with you
              {sharedWithMe.length > 0 ? ` (${sharedWithMe.length})` : ""}
            </h3>

            {sharedWithMe.length === 0 ? (
              <p className="rounded-3xl border border-dashed px-4 py-4 text-sm text-muted-foreground">
                No one has shared their cycle with you yet.
              </p>
            ) : (
              <>
                <ul className="divide-y divide-foreground/7 overflow-hidden rounded-3xl bg-muted">
                  {sharedWithMe.map((item) => {
                    const isBusy = busyIds.has(item.id);
                    const sharedNotifyId = `cycle-shared-notify-${item.id}`;

                    return (
                      <li
                        key={item.id}
                        className="flex flex-col gap-2.5 p-3.5 sm:px-4"
                      >
                        <div className="flex items-center gap-3">
                          <UserAvatar
                            user={item.owner}
                            className="size-9 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-foreground">
                              {item.owner.name}
                            </p>
                            <p className="truncate text-xs font-medium text-muted-foreground">
                              {ACCESS_LABELS[item.access]}
                            </p>
                          </div>
                          <Button
                            type="button"
                            variant="outline"
                            className={`${controlClass} shrink-0`}
                            onClick={() => setLeaving(item)}
                          >
                            <LogOutIcon
                              data-icon="inline-start"
                              aria-hidden="true"
                            />
                            Leave
                          </Button>
                        </div>

                        {item.notify ? (
                          <div className="flex min-h-10 items-center justify-between gap-3">
                            <Label
                              htmlFor={sharedNotifyId}
                              className="flex min-w-0 cursor-pointer items-center gap-2 text-xs font-semibold text-foreground"
                            >
                              <BellIcon
                                aria-hidden="true"
                                className="size-4 shrink-0 text-muted-foreground"
                              />
                              <span className="truncate">Notifications</span>
                            </Label>
                            <Switch
                              id={sharedNotifyId}
                              aria-label={`Notifications for ${item.owner.name}'s cycle`}
                              checked={!item.muted}
                              disabled={isBusy}
                              onCheckedChange={(checked) =>
                                void handleToggleMuted(item, !checked)
                              }
                            />
                          </div>
                        ) : (
                          <p className="text-xs text-muted-foreground">
                            {item.owner.name} hasn&apos;t turned on
                            notifications.
                          </p>
                        )}

                        {rowFailure?.id === item.id ? (
                          <InlineError message={rowFailure.message} />
                        ) : null}
                      </li>
                    );
                  })}
                </ul>

                {hasNotifyingShared ? (
                  <p className="text-xs/relaxed text-muted-foreground">
                    Notifications reach devices where push is turned on in
                    Rewind.{" "}
                    <Link
                      href="/app/settings"
                      onClick={() => onOpenChange(false)}
                      className="relative inline rounded-sm font-semibold text-primary underline-offset-4 outline-none after:absolute after:-inset-x-1 after:-inset-y-2.5 hover:underline focus-visible:ring-3 focus-visible:ring-ring/40"
                    >
                      Settings
                    </Link>
                  </p>
                ) : null}
              </>
            )}
          </section>
        </div>
      </SidePanel>

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(next) => {
          if (!next) setRemoving(null);
        }}
        title={`Remove ${removing?.person.name ?? "this person"}?`}
        description={`${removing?.person.name ?? "This person"} will immediately lose access to your cycle data.`}
        confirmLabel="Remove"
        onConfirm={async () => {
          if (!removing) return;
          const result = await removeCycleShareAction(removing.id);
          if ("error" in result) return result.error;
          setShares((prev) => prev.filter((item) => item.id !== removing.id));
          toast.success(`Removed ${removing.person.name}`);
        }}
      />

      <ConfirmDialog
        open={leaving !== null}
        onOpenChange={(next) => {
          if (!next) setLeaving(null);
        }}
        title={`Leave ${leaving?.owner.name ?? "this"}'s cycle?`}
        description={`You'll stop seeing ${leaving?.owner.name ?? "this person"}'s cycle data. They can share it again anytime.`}
        confirmLabel="Leave"
        onConfirm={async () => {
          if (!leaving) return;
          const result = await removeCycleShareAction(leaving.id);
          if ("error" in result) return result.error;
          setSharedWithMe((prev) =>
            prev.filter((item) => item.id !== leaving.id),
          );
          toast.success(`Left ${leaving.owner.name}'s cycle`);
        }}
      />
    </>
  );
}
