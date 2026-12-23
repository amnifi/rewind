"use client";

import { BellIcon, BellOffIcon, EllipsisIcon, LogOutIcon } from "lucide-react";
import { useState } from "react";
import {
  leaveCycleShareAction,
  setCycleShareMutedAction,
} from "@/app/app/cycle/actions";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import type { SharedCycle } from "@/lib/cycle-types";
import { cn } from "@/lib/utils";

const menuItemClass =
  "min-h-11 gap-2 rounded-lg text-sm font-semibold md:min-h-9";

/**
 * The ⋯ menu for a cycle shared with the signed-in user, on the Cycle person
 * tile: toggle period notifications (when the owner turned them on) or leave
 * the shared cycle.
 */
export function CycleShareMenu({
  share,
  ownerName,
}: {
  share: SharedCycle;
  ownerName: string;
}) {
  const [muted, setMuted] = useState(share.muted);
  const [seenShare, setSeenShare] = useState(share);
  const [muting, setMuting] = useState(false);
  const [leaving, setLeaving] = useState(false);

  // Sync local mute state whenever fresh server props arrive.
  if (share !== seenShare) {
    setSeenShare(share);
    setMuted(share.muted);
  }

  async function handleToggleMuted(nextMuted: boolean) {
    if (muting || nextMuted === muted) return;
    const previousMuted = muted;
    setMuted(nextMuted);
    setMuting(true);
    try {
      const result = await setCycleShareMutedAction(share.id, nextMuted);
      if ("error" in result) {
        setMuted(previousMuted);
        toast.error("Couldn't update notifications", {
          description: result.error,
        });
        return;
      }
      setMuted(result.share.muted);
      toast.success(
        result.share.muted
          ? `Notifications off for ${ownerName}'s cycle`
          : `Notifications on for ${ownerName}'s cycle`,
      );
    } catch {
      setMuted(previousMuted);
      toast.error("Couldn't update notifications. Try again.");
    } finally {
      setMuting(false);
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Options for ${ownerName}'s cycle`}
          title={`Options for ${ownerName}'s cycle`}
          className="pressable grid size-10 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors outline-none hover:bg-foreground/5 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 data-popup-open:bg-foreground/5 data-popup-open:text-foreground md:size-9 [&_svg]:size-4"
        >
          <EllipsisIcon aria-hidden="true" />
        </DropdownMenuTrigger>

        <DropdownMenuContent
          align="end"
          sideOffset={6}
          className="w-56 rounded-2xl p-1.5"
        >
          {share.notify ? (
            <>
              <DropdownMenuCheckboxItem
                className={cn(menuItemClass, "py-1.5 pr-8 pl-2")}
                checked={!muted}
                disabled={muting}
                onCheckedChange={(checked) => void handleToggleMuted(!checked)}
              >
                {muted ? (
                  <BellOffIcon
                    aria-hidden="true"
                    className="text-muted-foreground"
                  />
                ) : (
                  <BellIcon
                    aria-hidden="true"
                    className="text-muted-foreground"
                  />
                )}
                <span>Notifications</span>
              </DropdownMenuCheckboxItem>
              <DropdownMenuSeparator className="my-1" />
            </>
          ) : null}

          <DropdownMenuItem
            variant="destructive"
            className={cn(menuItemClass, "px-2 py-1.5")}
            onClick={() => setLeaving(true)}
          >
            <LogOutIcon aria-hidden="true" />
            <span>Leave</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ConfirmDialog
        open={leaving}
        onOpenChange={setLeaving}
        title={`Leave ${ownerName}'s cycle?`}
        description={`You'll stop seeing ${ownerName}'s cycle data. They can share it again anytime.`}
        confirmLabel="Leave"
        onConfirm={async () => {
          // On success the action navigates to /app/cycle itself.
          const result = await leaveCycleShareAction(share.id);
          return result.error;
        }}
      />
    </>
  );
}
