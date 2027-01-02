"use client";

import { format } from "date-fns";
import {
  BadgeCheckIcon,
  BadgeXIcon,
  BanIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  EyeOffIcon,
  LogOutIcon,
  MonitorSmartphoneIcon,
  MoreHorizontalIcon,
  SearchIcon,
  ShieldCheckIcon,
  ShieldOffIcon,
  Trash2Icon,
  UndoIcon,
  UserPlusIcon,
  VenetianMaskIcon,
} from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { updateUserVerified } from "@/app/app/admin/actions";
import { ChoiceSelect } from "@/components/app/choice-select";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { pollPresence } from "@/components/app/poll-presence";
import {
  PresenceStatus,
  usePresenceOnline,
} from "@/components/app/presence-status";
import { UserAvatar } from "@/components/app/user-menu";
import { AuthError, PasswordInput } from "@/components/auth/auth-fields";
import { IconTile, StatusPill } from "@/components/brand/primitives";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { useDateFormat } from "@/components/use-date-format";
import { authClient } from "@/lib/auth-client";
import { HEARTBEAT_MS, type Presence } from "@/lib/presence-time";

const PAGE_SIZE = 20;
const controlClass = "h-10 md:h-9";
const itemClass = "h-10 gap-3 rounded-lg px-2 md:h-9";

type AdminUser = {
  id: string;
  name: string;
  email: string;
  image?: string | null;
  role?: string | null;
  emailVerified: boolean;
  banned: boolean | null;
  banReason?: string | null;
  banExpires?: Date | string | null;
  createdAt: Date | string;
};

function isAdmin(user: AdminUser) {
  return (user.role ?? "").split(",").some((part) => part.trim() === "admin");
}

type Pending =
  | { kind: "role"; user: AdminUser }
  | { kind: "ban"; user: AdminUser }
  | { kind: "delete"; user: AdminUser }
  | { kind: "revoke"; user: AdminUser }
  | { kind: "unverify"; user: AdminUser }
  | { kind: "sessions"; user: AdminUser }
  | null;

export function UsersAdmin({ currentUserId }: { currentUserId: string }) {
  const f = useDateFormat();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  // Search, page and filter live in the URL: ?q=&page=&unverified=1, with the
  // page counted from 1 and defaults left out.
  const query = searchParams.get("q") ?? "";
  const pageNumber = Number.parseInt(searchParams.get("page") ?? "1", 10);
  const page =
    Number.isFinite(pageNumber) && pageNumber > 1 ? pageNumber - 1 : 0;
  const unverifiedOnly = searchParams.get("unverified") === "1";
  const [search, setSearch] = useState(query);
  const [seenQuery, setSeenQuery] = useState(query);
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const requestId = useRef(0);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending>(null);
  const [creating, setCreating] = useState(false);
  const [presence, setPresence] = useState<Record<string, Presence>>({});

  // Back and forward change the URL and the search box follows. A box that
  // already differed holds newer typing, and this is only its echo.
  if (seenQuery !== query) {
    setSeenQuery(query);
    if (search.trim() === seenQuery) setSearch(query);
  }

  const setUrl = useCallback(
    (changes: Record<string, string | null>, push = false) => {
      const next = new URLSearchParams(window.location.search);
      for (const [key, value] of Object.entries(changes)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      const qs = next.toString();
      const url = qs ? `${pathname}?${qs}` : pathname;
      // Back steps through pages, not through every keystroke.
      if (push) router.push(url, { scroll: false });
      else router.replace(url, { scroll: false });
    },
    [pathname, router],
  );

  const key = `${page}|${query}|${unverifiedOnly}`;
  const loading = loadedKey !== key;

  const load = useCallback(async () => {
    const id = ++requestId.current;
    const { data, error } = await authClient.admin.listUsers({
      query: {
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
        sortBy: "createdAt",
        sortDirection: "desc",
        ...(unverifiedOnly
          ? { filterField: "emailVerified", filterValue: false }
          : {}),
        ...(query
          ? {
              searchValue: query,
              searchField: query.includes("@") ? "email" : "name",
              searchOperator: "contains",
            }
          : {}),
      },
    });
    // Latest request wins.
    if (id !== requestId.current) return;
    setLoadedKey(key);
    if (error) {
      setError(error.message ?? "Could not load users");
      return;
    }
    // A page number past the end (an old link): go to the last page.
    if (page > 0 && page * PAGE_SIZE >= data.total) {
      const last = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
      setUrl({ page: last > 1 ? String(last) : null });
      return;
    }
    setError(null);
    setUsers(data.users as AdminUser[]);
    setTotal(data.total);
  }, [page, query, unverifiedOnly, key, setUrl]);

  useEffect(() => {
    load();
  }, [load]);

  // Status for the users on screen, kept fresh while the page is open.
  const userIds = users?.map((user) => user.id).join(",") ?? "";
  useEffect(() => {
    if (!userIds) return;
    let cancelled = false;
    const refresh = () =>
      pollPresence({ kind: "admin", userIds: userIds.split(",") })
        .then((next) => {
          if (!cancelled && next) setPresence(next);
        })
        .catch(() => {});
    refresh();
    const timer = setInterval(refresh, HEARTBEAT_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [userIds]);

  // Debounce typing into the search box.
  useEffect(() => {
    if (search.trim() === query) return;
    const timer = setTimeout(() => {
      setUrl({ q: search.trim() || null, page: null });
    }, 300);
    return () => clearTimeout(timer);
  }, [search, query, setUrl]);

  /** Runs an admin action and toasts `success`. Failures return the message
   * for dialogs to show inline; pass `failure` (menu actions) to toast it. */
  async function run(
    action: () => Promise<{ error: { message?: string } | null }>,
    { success, failure }: { success: string; failure?: string },
  ) {
    const { error } = await action();
    if (error) {
      const message = error.message ?? "Something went wrong";
      if (failure) toast.failed(failure, message);
      return message;
    }
    toast.success(success);
    await load();
    // Dashboard counts are server-rendered; re-fetch them.
    router.refresh();
  }

  async function impersonate(user: AdminUser) {
    const { error } = await authClient.admin.impersonateUser({
      userId: user.id,
    });
    if (error) {
      toast.failed(`Couldn't impersonate ${user.name}`, error);
      return;
    }
    window.location.href = "/app";
  }

  /** Verification is Better Auth's `emailVerified`; unverifying signs out. */
  function setVerified(user: AdminUser, verified: boolean) {
    return run(
      async () => {
        const result = await updateUserVerified(user.id, verified);
        return { error: "error" in result ? { message: result.error } : null };
      },
      verified
        ? {
            success: `Verified ${user.name}`,
            failure: `Couldn't verify ${user.name}`,
          }
        : { success: `Unverified ${user.name}` },
    );
  }

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const status =
    users === null
      ? ""
      : loading
        ? "Loading users…"
        : `Page ${page + 1} of ${pages}, ${total} ${total === 1 ? "user" : "users"}`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 sm:flex-row">
        <InputGroup className="h-10 flex-1 rounded-xl bg-muted md:h-9">
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            type="search"
            aria-label="Search users"
            placeholder="Search by name or email…"
            name="search"
            autoComplete="off"
            spellCheck={false}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </InputGroup>
        <Button
          variant={unverifiedOnly ? "secondary" : "outline"}
          className={controlClass}
          aria-pressed={unverifiedOnly}
          onClick={() =>
            setUrl({ unverified: unverifiedOnly ? null : "1", page: null })
          }
        >
          <BadgeXIcon data-icon="inline-start" />
          Unverified
        </Button>
        <Button className={controlClass} onClick={() => setCreating(true)}>
          <UserPlusIcon data-icon="inline-start" />
          New user
        </Button>
      </div>

      <output className="sr-only">{status}</output>

      {error ? (
        <div className="flex flex-col items-start gap-2">
          <AuthError message={error} />
          <Button
            variant="outline"
            className={controlClass}
            onClick={() => void load()}
          >
            Try again
          </Button>
        </div>
      ) : null}

      {users === null ? (
        error ? null : (
          <Skeleton className="h-80 w-full rounded-3xl" />
        )
      ) : users.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-3xl bg-muted p-8 text-center text-sm text-muted-foreground">
          <p>
            {query ? `No users match “${query}”.` : "Everyone is verified."}
          </p>
          <Button
            variant="outline"
            className={controlClass}
            onClick={() => {
              if (query) {
                setSearch("");
                setUrl({ q: null, page: null });
              } else setUrl({ unverified: null, page: null });
            }}
          >
            {query ? "Clear search" : "Show all users"}
          </Button>
        </div>
      ) : (
        <ul
          aria-busy={loading}
          className="flex flex-col divide-y divide-foreground/7 overflow-hidden rounded-3xl bg-muted transition-opacity aria-busy:opacity-60"
        >
          {users.map((user) => {
            const self = user.id === currentUserId;
            const admin = isAdmin(user);
            return (
              <li key={user.id} className="flex items-center gap-3 px-4 py-3">
                <UserPresenceAvatar user={user} presence={presence[user.id]} />
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <p className="truncate text-[0.9375rem] font-semibold">
                      {user.name}
                    </p>
                    {admin ? (
                      <StatusPill tone="warning" icon={ShieldCheckIcon}>
                        Admin
                      </StatusPill>
                    ) : null}
                    {user.emailVerified ? null : (
                      <StatusPill tone="info" icon={BadgeXIcon}>
                        Unverified
                      </StatusPill>
                    )}
                    {user.banned ? (
                      <StatusPill tone="destructive" icon={BanIcon}>
                        Banned
                      </StatusPill>
                    ) : null}
                  </div>
                  <p className="truncate text-xs text-muted-foreground">
                    {user.email}
                    <span className="hidden sm:inline">
                      {" "}
                      · joined{" "}
                      <span className="num">
                        {format(new Date(user.createdAt), f.dayMonthYear)}
                      </span>
                    </span>
                  </p>
                  <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    <PresenceStatus presence={presence[user.id]} showNever />
                    {presence[user.id]?.showOnline === false ? (
                      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                        <EyeOffIcon aria-hidden="true" className="size-3.5" />
                        Hidden from teammates
                      </span>
                    ) : null}
                  </div>
                  {user.banned && user.banReason ? (
                    <p className="truncate text-xs text-destructive tabular-nums">
                      {user.banReason}
                      {user.banExpires
                        ? ` · until ${format(new Date(user.banExpires), f.dayMonthYear)}`
                        : ""}
                    </p>
                  ) : null}
                </div>
                {self ? (
                  <StatusPill tone="muted">You</StatusPill>
                ) : (
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-10 shrink-0 text-muted-foreground md:size-9"
                          aria-label={`Actions for ${user.name}`}
                        />
                      }
                    >
                      <MoreHorizontalIcon />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                      align="end"
                      className="w-56 rounded-xl p-1.5"
                    >
                      {user.emailVerified ? (
                        <DropdownMenuItem
                          className={itemClass}
                          onClick={() => setPending({ kind: "unverify", user })}
                        >
                          <IconTile icon={BadgeXIcon} tone="info" size="xs" />
                          Unverify
                        </DropdownMenuItem>
                      ) : (
                        <DropdownMenuItem
                          className={itemClass}
                          onClick={() => setVerified(user, true)}
                        >
                          <IconTile
                            icon={BadgeCheckIcon}
                            tone="success"
                            size="xs"
                          />
                          Verify
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem
                        className={itemClass}
                        onClick={() => setPending({ kind: "role", user })}
                      >
                        <IconTile
                          icon={admin ? ShieldOffIcon : ShieldCheckIcon}
                          tone="warning"
                          size="xs"
                        />
                        {admin ? "Remove admin" : "Make admin"}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        className={itemClass}
                        disabled={admin || Boolean(user.banned)}
                        onClick={() => impersonate(user)}
                      >
                        <IconTile
                          icon={VenetianMaskIcon}
                          tone="violet"
                          size="xs"
                        />
                        Impersonate
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        className={itemClass}
                        onClick={() => setPending({ kind: "sessions", user })}
                      >
                        <IconTile
                          icon={MonitorSmartphoneIcon}
                          tone="info"
                          size="xs"
                        />
                        View sessions
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        className={itemClass}
                        onClick={() => setPending({ kind: "revoke", user })}
                      >
                        <IconTile icon={LogOutIcon} tone="info" size="xs" />
                        Sign out everywhere
                      </DropdownMenuItem>
                      <DropdownMenuSeparator className="my-1" />
                      {user.banned ? (
                        <DropdownMenuItem
                          className={itemClass}
                          onClick={() =>
                            run(
                              () =>
                                authClient.admin.unbanUser({ userId: user.id }),
                              {
                                success: `Unbanned ${user.name}`,
                                failure: `Couldn't unban ${user.name}`,
                              },
                            )
                          }
                        >
                          <IconTile icon={UndoIcon} tone="success" size="xs" />
                          Unban
                        </DropdownMenuItem>
                      ) : (
                        <DropdownMenuItem
                          variant="destructive"
                          className={itemClass}
                          onClick={() => setPending({ kind: "ban", user })}
                        >
                          <IconTile
                            icon={BanIcon}
                            tone="destructive"
                            size="xs"
                          />
                          Ban
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem
                        variant="destructive"
                        className={itemClass}
                        onClick={() => setPending({ kind: "delete", user })}
                      >
                        <IconTile
                          icon={Trash2Icon}
                          tone="destructive"
                          size="xs"
                        />
                        Delete user
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {pages > 1 ? (
        <nav
          aria-label="Pagination"
          className="flex items-center justify-between gap-4"
        >
          <Button
            variant="outline"
            className={controlClass}
            disabled={page === 0}
            onClick={() =>
              setUrl({ page: page > 1 ? String(page) : null }, true)
            }
          >
            <ChevronLeftIcon data-icon="inline-start" />
            Previous
          </Button>
          <span className="num text-sm font-semibold text-muted-foreground">
            Page {page + 1} of {pages}
          </span>
          <Button
            variant="outline"
            className={controlClass}
            disabled={page + 1 >= pages}
            onClick={() => setUrl({ page: String(page + 2) }, true)}
          >
            Next
            <ChevronRightIcon data-icon="inline-end" />
          </Button>
        </nav>
      ) : null}

      <BanDialog
        user={pending?.kind === "ban" ? pending.user : null}
        onClose={() => setPending(null)}
        onBan={(body, name) =>
          run(() => authClient.admin.banUser(body), {
            success: `Banned ${name}`,
          })
        }
      />
      <ConfirmDialog
        open={pending?.kind === "role"}
        onOpenChange={(open) => !open && setPending(null)}
        title={
          pending && isAdmin(pending.user)
            ? `Remove ${pending.user.name} as admin?`
            : `Make ${pending?.user.name ?? "this user"} an admin?`
        }
        description={
          pending && isAdmin(pending.user)
            ? "They lose access to this admin area and can no longer manage users."
            : "They can manage every account on this server, including yours."
        }
        confirmLabel={
          pending && isAdmin(pending.user) ? "Remove admin" : "Make admin"
        }
        destructive={pending ? isAdmin(pending.user) : false}
        icon={ShieldCheckIcon}
        onConfirm={() => {
          if (!pending) return Promise.resolve(undefined);
          const { user } = pending;
          const admin = isAdmin(user);
          return run(
            () =>
              authClient.admin.setRole({
                userId: user.id,
                role: admin ? "user" : "admin",
              }),
            {
              success: admin
                ? `Removed ${user.name} as admin`
                : `Made ${user.name} an admin`,
            },
          );
        }}
      />
      <ConfirmDialog
        open={pending?.kind === "revoke"}
        onOpenChange={(open) => !open && setPending(null)}
        title="Sign out everywhere?"
        description={`${pending?.user.name ?? "This user"} will be signed out on every device.`}
        confirmLabel="Sign out"
        onConfirm={() =>
          run(
            () =>
              authClient.admin.revokeUserSessions({
                userId: pending?.user.id ?? "",
              }),
            {
              success: `Signed ${pending?.user.name ?? "user"} out everywhere`,
            },
          )
        }
      />
      <ConfirmDialog
        open={pending?.kind === "unverify"}
        onOpenChange={(open) => !open && setPending(null)}
        title="Unverify user?"
        description={`${pending?.user.name ?? "This user"} is signed out everywhere and can't log in until verified again.`}
        confirmLabel="Unverify"
        onConfirm={async () =>
          pending ? setVerified(pending.user, false) : undefined
        }
      />
      <ConfirmDialog
        open={pending?.kind === "delete"}
        onOpenChange={(open) => !open && setPending(null)}
        title="Delete user?"
        description={`${pending?.user.email ?? "This account"} and its sessions are removed for good.`}
        confirmLabel="Delete user"
        onConfirm={() =>
          run(
            () =>
              authClient.admin.removeUser({ userId: pending?.user.id ?? "" }),
            { success: `Deleted ${pending?.user.name ?? "user"}` },
          )
        }
      />
      <SessionsDialog
        user={pending?.kind === "sessions" ? pending.user : null}
        onClose={() => setPending(null)}
      />
      <CreateUserDialog
        open={creating}
        onOpenChange={setCreating}
        onCreated={() => {
          load();
          router.refresh();
        }}
      />
    </div>
  );
}

function UserPresenceAvatar({
  user,
  presence,
}: {
  user: AdminUser;
  presence: Presence | undefined;
}) {
  return <UserAvatar user={user} online={usePresenceOnline(presence)} />;
}

const banDurations = [
  { label: "Until unbanned", seconds: 0 },
  { label: "1 day", seconds: 60 * 60 * 24 },
  { label: "7 days", seconds: 60 * 60 * 24 * 7 },
  { label: "30 days", seconds: 60 * 60 * 24 * 30 },
];

function BanDialog({
  user,
  onClose,
  onBan,
}: {
  user: AdminUser | null;
  onClose: () => void;
  onBan: (
    body: {
      userId: string;
      banReason?: string;
      banExpiresIn?: number;
    },
    name: string,
  ) => Promise<string | undefined>;
}) {
  const [reason, setReason] = useState("");
  const [duration, setDuration] = useState(0);

  function close() {
    setReason("");
    setDuration(0);
    onClose();
  }

  return (
    <ConfirmDialog
      open={user !== null}
      onOpenChange={(open) => !open && close()}
      title={`Ban ${user?.name ?? "this user"}?`}
      description="They're signed out now and can't sign in until the ban ends."
      confirmLabel="Ban user"
      onConfirm={async () =>
        user
          ? onBan(
              {
                userId: user.id,
                banReason: reason.trim() || undefined,
                banExpiresIn: duration || undefined,
              },
              user.name,
            )
          : undefined
      }
    >
      <FieldGroup className="gap-4">
        <Field>
          <FieldLabel htmlFor="ban-reason">Reason</FieldLabel>
          <Input
            id="ban-reason"
            name="reason"
            autoComplete="off"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Optional, shown to the user…"
            className={controlClass}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="ban-duration">Duration</FieldLabel>
          <ChoiceSelect
            id="ban-duration"
            value={String(duration)}
            onChange={(next) => setDuration(Number(next))}
            options={banDurations.map((option) => ({
              value: String(option.seconds),
              label: option.label,
            }))}
            className="rounded-xl"
          />
        </Field>
      </FieldGroup>
    </ConfirmDialog>
  );
}

function CreateUserDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const errorId = useId();

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    const { error } = await authClient.admin.createUser({
      name: String(form.get("name")),
      email: String(form.get("email")),
      password: String(form.get("password")),
      role: form.get("role") === "admin" ? "admin" : "user",
    });
    setPending(false);
    if (error) {
      setError(error.message ?? "Could not create the user");
      nameRef.current?.focus();
      return;
    }
    onOpenChange(false);
    toast.success("User created", {
      description: `${String(form.get("email"))} is verified and can sign in now.`,
    });
    onCreated();
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setError(null);
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>New user</DialogTitle>
            <DialogDescription>
              They can sign in right away with this password.
            </DialogDescription>
          </DialogHeader>
          <FieldGroup className="gap-4">
            <AuthError id={errorId} message={error} />
            <Field>
              <FieldLabel htmlFor="new-user-name">Name</FieldLabel>
              <Input
                id="new-user-name"
                ref={nameRef}
                name="name"
                // Someone else's details: the browser shouldn't offer the admin's own.
                autoComplete="off"
                aria-describedby={error ? errorId : undefined}
                className={controlClass}
                required
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="new-user-email">Email</FieldLabel>
              <Input
                id="new-user-email"
                name="email"
                type="email"
                autoComplete="off"
                spellCheck={false}
                aria-describedby={error ? errorId : undefined}
                className={controlClass}
                required
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="new-user-password">Password</FieldLabel>
              <PasswordInput
                id="new-user-password"
                name="password"
                autoComplete="new-password"
                aria-describedby={error ? errorId : undefined}
                minLength={8}
                required
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="new-user-role">Role</FieldLabel>
              <ChoiceSelect
                id="new-user-role"
                name="role"
                defaultValue="user"
                options={[
                  { value: "user", label: "User" },
                  { value: "admin", label: "Admin" },
                ]}
                className="rounded-xl"
              />
            </Field>
          </FieldGroup>
          <DialogFooter>
            <Button type="submit" className={controlClass} disabled={pending}>
              {pending && <Spinner />}
              Create user
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type UserSession = {
  token: string;
  userAgent?: string | null;
  ipAddress?: string | null;
  createdAt: Date | string;
  expiresAt: Date | string;
  impersonatedBy?: string | null;
};

function SessionsDialog({
  user,
  onClose,
}: {
  user: AdminUser | null;
  onClose: () => void;
}) {
  const f = useDateFormat();
  const [sessions, setSessions] = useState<UserSession[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<UserSession | null>(null);
  const userId = user?.id;
  const router = useRouter();
  // Latest request wins: a slow response for a previous user must not
  // overwrite the list of the user currently shown.
  const requestId = useRef(0);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    if (!userId) return;
    const { data, error } = await authClient.admin.listUserSessions({
      userId,
    });
    if (id !== requestId.current) return;
    if (error) {
      setError(error.message ?? "Could not load sessions");
      return;
    }
    setError(null);
    setSessions(data.sessions as UserSession[]);
  }, [userId]);

  // Another user's sessions: start from the skeleton again.
  const [shownFor, setShownFor] = useState(userId);
  if (shownFor !== userId) {
    setShownFor(userId);
    setSessions(null);
    setError(null);
  }
  useEffect(() => {
    load();
  }, [load]);

  async function revoke(token: string) {
    const { error } = await authClient.admin.revokeUserSession({
      sessionToken: token,
    });
    if (error) return error.message ?? "Could not revoke the session";
    toast.success("Session revoked");
    await load();
    router.refresh();
  }

  return (
    <Dialog open={user !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Sessions for {user?.name}</DialogTitle>
          <DialogDescription>
            Devices currently signed in to this account.
          </DialogDescription>
        </DialogHeader>
        <AuthError message={error} />
        {sessions === null ? (
          <Skeleton className="h-24 w-full rounded-3xl" />
        ) : sessions.length === 0 ? (
          <p className="text-sm text-muted-foreground">No active sessions.</p>
        ) : (
          <ul className="flex max-h-80 flex-col divide-y overflow-y-auto overscroll-contain">
            {sessions.map((item) => (
              <li key={item.token} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {item.userAgent || "Unknown device"}
                  </p>
                  <p className="truncate text-xs text-muted-foreground tabular-nums">
                    {item.ipAddress || "Unknown IP"} · signed in{" "}
                    {format(
                      new Date(item.createdAt),
                      `${f.dayMonthYear}, ${f.time}`,
                    )}
                  </p>
                </div>
                <Button
                  variant="outline"
                  className={controlClass}
                  aria-label={`Revoke session: ${item.userAgent || "Unknown device"}${item.ipAddress ? `, ${item.ipAddress}` : ""}`}
                  onClick={() => setRevoking(item)}
                >
                  Revoke
                </Button>
              </li>
            ))}
          </ul>
        )}
        <ConfirmDialog
          open={revoking !== null}
          onOpenChange={(open) => !open && setRevoking(null)}
          title="Revoke this session?"
          description={`${user?.name ?? "They"} will be signed out on that device.`}
          confirmLabel="Revoke"
          onConfirm={async () =>
            revoking ? revoke(revoking.token) : undefined
          }
        />
      </DialogContent>
    </Dialog>
  );
}
