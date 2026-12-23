"use client";

import {
  LogOutIcon,
  MoonIcon,
  SettingsIcon,
  ShieldCheckIcon,
  UserRoundIcon,
} from "lucide-react";
import Link from "next/link";
import { useIsAdmin } from "@/components/app/use-nav";
import { useSignOut } from "@/components/app/use-sign-out";
import { useTheme } from "@/components/theme-toggle";
import {
  Avatar,
  AvatarBadge,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export type UserMenuUser = {
  name: string;
  email: string;
  image?: string | null;
};

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

export function UserAvatar({
  user,
  online = false,
  className,
}: {
  user: UserMenuUser;
  /** A green dot in the corner; say it in text nearby too. */
  online?: boolean;
  className?: string;
}) {
  return (
    <Avatar className={cn("size-8 after:hidden", className)}>
      {user.image ? <AvatarImage src={user.image} alt="" /> : null}
      <AvatarFallback className="bg-secondary text-xs font-extrabold text-primary">
        {initials(user.name)}
      </AvatarFallback>
      {online ? (
        <AvatarBadge aria-hidden="true" className="bg-success" />
      ) : null}
    </Avatar>
  );
}

const itemClass =
  "h-10 gap-3 rounded-lg px-2 md:h-9 [&>svg]:size-4 [&>svg]:text-muted-foreground";

/**
 * The account menu: account, settings, admin, theme and sign out. `avatar`
 * is the phone header's round button; `rail` is the same button at the foot
 * of the desktop rail, with the menu opening beside it; `sidebar` is a row
 * with the avatar and name at the foot of the desktop sidebar, opening up.
 */
export function UserMenu({
  user,
  variant = "avatar",
}: {
  user: UserMenuUser;
  variant?: "avatar" | "rail" | "sidebar";
}) {
  const admin = useIsAdmin();
  const { theme, setTheme } = useTheme();
  const { signOut: handleSignOut, pending: signingOut } = useSignOut();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Account menu: settings, theme, sign out"
        title="Account, theme and sign out"
        className={
          variant === "sidebar"
            ? "pressable flex h-11 w-full min-w-0 items-center gap-2.5 rounded-xl px-1.5 text-left outline-none transition-colors hover:bg-foreground/6 focus-visible:ring-3 focus-visible:ring-ring/40 data-popup-open:bg-foreground/8"
            : "flex size-10 shrink-0 items-center justify-center rounded-full outline-none ring-offset-2 ring-offset-background transition-shadow hover:ring-2 hover:ring-primary/40 focus-visible:ring-3 focus-visible:ring-ring/40 data-popup-open:ring-2 data-popup-open:ring-primary"
        }
      >
        <UserAvatar user={user} />
        {variant === "sidebar" ? (
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">
              {user.name}
            </span>
            <span className="block truncate text-xs text-muted-foreground">
              {user.email}
            </span>
          </span>
        ) : null}
      </DropdownMenuTrigger>

      <DropdownMenuContent
        side={
          variant === "rail"
            ? "right"
            : variant === "sidebar"
              ? "top"
              : "bottom"
        }
        align={variant === "sidebar" ? "start" : "end"}
        sideOffset={8}
        className="w-72 rounded-2xl p-1.5"
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel className="p-0">
            <div className="flex items-center gap-3 p-2">
              <UserAvatar user={user} className="size-9" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-foreground">
                  {user.name}
                </p>
                <p className="truncate text-xs font-normal text-muted-foreground">
                  {user.email}
                </p>
              </div>
            </div>
          </DropdownMenuLabel>
        </DropdownMenuGroup>

        <DropdownMenuGroup className="py-1">
          {admin ? (
            <DropdownMenuItem
              className={itemClass}
              render={<Link href="/app/admin" />}
            >
              <ShieldCheckIcon />
              Admin
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem
            className={itemClass}
            render={<Link href="/app/settings/account" />}
          >
            <UserRoundIcon />
            Account
          </DropdownMenuItem>
          <DropdownMenuItem
            className={itemClass}
            render={<Link href="/app/settings" />}
          >
            <SettingsIcon />
            Settings
          </DropdownMenuItem>
          <DropdownMenuCheckboxItem
            checked={theme === "dark"}
            onCheckedChange={(checked) => setTheme(checked ? "dark" : "light")}
            className={cn(
              itemClass,
              "group/theme pr-2 [&>[data-slot=dropdown-menu-checkbox-item-indicator]]:hidden",
            )}
          >
            <MoonIcon />
            <span className="flex-1">Dark mode</span>
            {/* Switch look; the item itself carries the checkbox role. */}
            <span
              aria-hidden="true"
              className="flex h-5 w-9 shrink-0 items-center rounded-full bg-input p-0.5 transition-colors group-data-checked/theme:bg-primary"
            >
              <span className="size-4 rounded-full bg-background shadow-xs transition-transform group-data-checked/theme:translate-x-4" />
            </span>
          </DropdownMenuCheckboxItem>
        </DropdownMenuGroup>

        <DropdownMenuSeparator className="my-1" />

        <DropdownMenuItem
          variant="destructive"
          disabled={signingOut}
          onClick={handleSignOut}
          closeOnClick={false}
          className={itemClass}
        >
          <LogOutIcon />
          {signingOut ? "Signing out…" : "Sign out"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
