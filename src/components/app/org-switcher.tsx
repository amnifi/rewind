"use client";

import {
  Building2Icon,
  CheckIcon,
  ChevronsUpDownIcon,
  PlusIcon,
  SettingsIcon,
  UserIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { IconTile } from "@/components/brand/primitives";
import { CreateOrgDialog } from "@/components/org/create-org-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

const itemClass = "h-10 gap-3 rounded-lg px-2 md:h-9";

/** Picks the active organization (or none, for personal revisions). Hidden when
 * the sidebar is collapsed to icons, and for people with no team at all, so
 * solo use carries no team chrome (teams are created from the Organization
 * page in the user menu). */
export function OrgSwitcher({
  compact = false,
}: {
  /** The phone top bar: just the space's name, shown to everyone. */
  compact?: boolean;
}) {
  const router = useRouter();
  const { data: organizations, isPending } = authClient.useListOrganizations();
  const { data: active } = authClient.useActiveOrganization();
  const [creating, setCreating] = useState(false);
  const [switching, startTransition] = useTransition();

  function select(organizationId: string | null) {
    if (organizationId === (active?.id ?? null)) return;
    const name = organizationId
      ? (organizations?.find((org) => org.id === organizationId)?.name ??
        "team")
      : "Personal";
    startTransition(async () => {
      try {
        const { error } = await authClient.organization.setActive({
          organizationId,
        });
        if (error) {
          toast.failed(`Couldn't switch to ${name}`, error);
          return;
        }
      } catch (error) {
        toast.failed(`Couldn't switch to ${name}`, error);
        return;
      }
      toast.info(`Switched to ${name}`);
      router.refresh();
    });
  }

  if (isPending) {
    return compact ? (
      <Skeleton className="h-5 w-16 shrink-0" />
    ) : (
      <Skeleton className="h-10 w-full rounded-xl group-data-[collapsible=icon]:hidden" />
    );
  }

  if (!compact && !active && !organizations?.length) return null;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`${active?.name ?? "Personal"}, switch workspace`}
          disabled={switching}
          className={cn(
            "group/org relative flex items-center text-left text-sm outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/40",
            compact
              ? "h-11 max-w-24 min-w-0 shrink gap-0.5 rounded-lg px-1 text-xs font-semibold text-muted-foreground"
              : "h-10 w-full gap-2.5 rounded-xl bg-background pr-2 pl-1.5 shadow-soft ring-1 ring-foreground/7 hover:ring-foreground/15 data-popup-open:ring-foreground/15 group-data-[collapsible=icon]:hidden",
          )}
        >
          {compact ? null : (
            <IconTile
              icon={active ? Building2Icon : UserIcon}
              tone={active ? "violet" : "muted"}
              size="xs"
              className="rounded-[0.5rem]"
            />
          )}
          <span
            className={cn(
              "min-w-0 flex-1 truncate",
              !compact && "font-bold text-foreground",
            )}
          >
            {active?.name ?? "Personal"}
          </span>
          <ChevronsUpDownIcon
            className={cn(
              "shrink-0 text-muted-foreground group-hover/org:text-foreground",
              compact ? "size-3.5" : "size-4",
            )}
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          sideOffset={6}
          className={cn(
            "min-w-64 rounded-2xl p-1.5",
            !compact && "w-(--anchor-width)",
          )}
        >
          <DropdownMenuGroup>
            <DropdownMenuLabel className="text-[11px] font-extrabold tracking-wide text-muted-foreground uppercase">
              Workspaces
            </DropdownMenuLabel>
            <DropdownMenuItem
              className={itemClass}
              onClick={() => select(null)}
            >
              <IconTile icon={UserIcon} tone="muted" size="xs" />
              <span className="flex-1 truncate">Personal</span>
              <CheckIcon
                className={cn("size-4 text-primary", active && "invisible")}
              />
            </DropdownMenuItem>
            {organizations?.map((org) => (
              <DropdownMenuItem
                key={org.id}
                className={itemClass}
                onClick={() => select(org.id)}
              >
                <IconTile icon={Building2Icon} tone="violet" size="xs" />
                <span className="flex-1 truncate">{org.name}</span>
                <CheckIcon
                  className={cn(
                    "size-4 text-primary",
                    active?.id !== org.id && "invisible",
                  )}
                />
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
          <DropdownMenuSeparator className="my-1" />
          <DropdownMenuItem
            className={itemClass}
            onClick={() => setCreating(true)}
          >
            <IconTile icon={PlusIcon} size="xs" />
            New organization
          </DropdownMenuItem>
          {active ? (
            <DropdownMenuItem
              className={itemClass}
              render={<Link href="/app/settings/team" />}
            >
              <IconTile icon={SettingsIcon} tone="muted" size="xs" />
              Organization settings
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      <CreateOrgDialog open={creating} onOpenChange={setCreating} />
    </>
  );
}
