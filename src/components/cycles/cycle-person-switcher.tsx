"use client";

import {
  CheckIcon,
  ChevronsUpDownIcon,
  EyeIcon,
  LockKeyholeIcon,
  PencilIcon,
  UsersRoundIcon,
} from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { UserAvatar } from "@/components/app/user-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { CyclePerson, SharedCycle } from "@/lib/cycle-types";
import { cn } from "@/lib/utils";
import { ACCESS_LABELS } from "./cycle-format";
import { CycleShareMenu } from "./cycle-share-menu";

const itemClass = "min-h-11 gap-2.5 rounded-lg px-2 py-1.5 md:min-h-9";

const tileClass =
  "hue-cycle flex min-h-15 w-full min-w-0 items-center gap-3 rounded-3xl bg-muted py-2 pr-2 pl-3 text-left";

/** Avatar, whose cycle it is, and a muted line with the access or privacy. */
function TileBody({
  person,
  title,
  icon: Icon,
  detail,
}: {
  person: CyclePerson;
  title: string;
  icon: typeof EyeIcon;
  detail: string;
}) {
  return (
    <>
      <UserAvatar user={person} className="size-10 shrink-0" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[0.9375rem] font-bold text-foreground">
          {title}
        </span>
        <span className="flex min-w-0 items-center gap-1 text-[0.8125rem] font-medium text-muted-foreground">
          <Icon aria-hidden="true" className="size-3 shrink-0" />
          <span className="truncate">{detail}</span>
        </span>
      </span>
    </>
  );
}

/**
 * Whose cycle the Cycle pages show: a full-width tile above the tabs, shared
 * by every Cycle page. With 2 or more people to pick from ("You" when the
 * user tracks their own cycle, plus each shared owner) it opens a dropdown
 * that sets `?owner=` and keeps the current tab; with one, it is a static
 * info tile. A shared cycle gets the ⋯ menu (notifications, leave) beside it.
 */
export function CyclePersonSwitcher({
  currentUser,
  ownTracking,
  sharedWithMe,
  sharingCount,
}: {
  currentUser: CyclePerson;
  ownTracking: boolean;
  sharedWithMe: SharedCycle[];
  sharingCount: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [switching, startTransition] = useTransition();

  const optionCount = (ownTracking ? 1 : 0) + sharedWithMe.length;
  const ownerParam = searchParams.get("owner");
  const matchedShared =
    ownerParam && ownerParam !== currentUser.id
      ? (sharedWithMe.find((entry) => entry.owner.id === ownerParam) ?? null)
      : null;
  const activeShared =
    matchedShared ?? (!ownTracking ? (sharedWithMe[0] ?? null) : null);

  const activeLabel = activeShared ? activeShared.owner.name : "You";
  const tile = activeShared ? (
    <TileBody
      person={activeShared.owner}
      title={`${activeShared.owner.name}'s cycle`}
      icon={activeShared.access === "edit" ? PencilIcon : EyeIcon}
      detail={`${ACCESS_LABELS[activeShared.access]} · shared with you`}
    />
  ) : (
    <TileBody
      person={currentUser}
      title="Your cycle"
      icon={sharingCount > 0 ? UsersRoundIcon : LockKeyholeIcon}
      detail={
        sharingCount > 0
          ? `Shared with ${sharingCount} ${sharingCount === 1 ? "person" : "people"}`
          : "Private to you"
      }
    />
  );
  const menu = activeShared ? (
    <CycleShareMenu share={activeShared} ownerName={activeShared.owner.name} />
  ) : null;

  if (optionCount < 2) {
    if (!ownTracking && !activeShared) return null;
    return (
      <section aria-label="Whose cycle" className={tileClass}>
        {tile}
        {menu}
      </section>
    );
  }

  function switchTo(ownerId: string | null) {
    const currentId = activeShared ? activeShared.owner.id : null;
    if (ownerId === currentId && !(ownerId === null && ownerParam !== null)) {
      return;
    }
    const next = new URLSearchParams(searchParams.toString());
    if (ownerId) {
      next.set("owner", ownerId);
    } else {
      next.delete("owner");
    }
    const query = next.toString();
    startTransition(() => {
      router.push(query ? `${pathname}?${query}` : pathname, { scroll: false });
    });
  }

  return (
    <section aria-label="Whose cycle" className={cn(tileClass, "p-1.5")}>
      <DropdownMenu>
        <DropdownMenuTrigger
          disabled={switching}
          aria-label={`Viewing ${activeLabel === "You" ? "your" : `${activeLabel}'s`} cycle, switch person`}
          className="pressable group/cycle-switcher flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-[1.125rem] py-1 pr-2 pl-1.5 text-left outline-none transition-colors hover:bg-foreground/5 focus-visible:ring-3 focus-visible:ring-ring/40 data-popup-open:bg-foreground/5"
        >
          {tile}
          <ChevronsUpDownIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground group-hover/cycle-switcher:text-foreground"
          />
        </DropdownMenuTrigger>

        <DropdownMenuContent
          align="start"
          sideOffset={6}
          className="w-(--anchor-width) max-w-[calc(100vw-2rem)] min-w-64 rounded-2xl p-1.5 sm:w-80"
        >
          {ownTracking ? (
            <>
              <DropdownMenuGroup>
                <DropdownMenuLabel className="text-[11px] font-extrabold tracking-wide text-muted-foreground uppercase">
                  Whose cycle
                </DropdownMenuLabel>

                <DropdownMenuItem
                  className={itemClass}
                  onClick={() => switchTo(null)}
                >
                  <UserAvatar user={currentUser} className="size-7 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-foreground">
                      You
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {currentUser.name}
                    </p>
                  </div>
                  <CheckIcon
                    aria-hidden="true"
                    className={cn(
                      "size-4 shrink-0 text-primary",
                      activeShared !== null && "invisible",
                    )}
                  />
                </DropdownMenuItem>
              </DropdownMenuGroup>

              <DropdownMenuSeparator className="my-1" />
            </>
          ) : null}

          <DropdownMenuGroup>
            <DropdownMenuLabel className="text-[11px] font-extrabold tracking-wide text-muted-foreground uppercase">
              Shared with you
            </DropdownMenuLabel>

            {sharedWithMe.map((entry) => {
              const selected = activeShared?.owner.id === entry.owner.id;
              return (
                <DropdownMenuItem
                  key={entry.id}
                  className={itemClass}
                  onClick={() => switchTo(entry.owner.id)}
                >
                  <UserAvatar user={entry.owner} className="size-7 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {entry.owner.name}
                    </p>
                    <p className="truncate text-xs font-medium text-muted-foreground">
                      {ACCESS_LABELS[entry.access]}
                    </p>
                  </div>
                  <CheckIcon
                    aria-hidden="true"
                    className={cn(
                      "size-4 shrink-0 text-primary",
                      !selected && "invisible",
                    )}
                  />
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      {menu}
    </section>
  );
}
