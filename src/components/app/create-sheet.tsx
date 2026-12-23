"use client";

import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { QuickAdd } from "@/components/reminders/quick-add";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from "@/components/ui/drawer";
import { toast } from "@/components/ui/toast";
import { useIsMobile } from "@/hooks/use-mobile";

/**
 * Create: a new revision without leaving the page ("call mom tomorrow 5pm"),
 * its categories and how to remember it. An iOS-style sheet with Cancel and
 * the title on phones (the tab bar's + button), a dialog on desktop (the
 * sidebar's + button).
 */
export function CreateSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const isMobile = useIsMobile();
  const pathname = usePathname();
  // Put the sheet away when navigating elsewhere.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs on navigation.
  useEffect(() => {
    onOpenChange(false);
  }, [pathname]);

  const body = open ? (
    <QuickAdd
      onAdded={() => {
        onOpenChange(false);
        toast.success("Revision added");
      }}
    />
  ) : null;

  // iOS sheet header: Cancel on the left, the title centred.
  const header = (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center">
      <DrawerPrimitive.Close className="-ml-2 h-11 justify-self-start rounded-full px-2 text-[1.0625rem] font-medium text-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/40">
        Cancel
      </DrawerPrimitive.Close>
      <DrawerTitle className="text-[1.0625rem] font-bold">
        New revision
      </DrawerTitle>
      <span />
    </div>
  );

  return isMobile ? (
    <Drawer open={open} onOpenChange={onOpenChange} showSwipeHandle>
      <DrawerPrimitive.VirtualKeyboardProvider>
        <DrawerContent className="rounded-t-[2.125rem] border-t-0">
          <div className="flex min-h-0 flex-col gap-3.5 overflow-y-auto overscroll-contain px-4 pt-1 pb-[max(--spacing(4),env(safe-area-inset-bottom))]">
            {header}
            <DrawerDescription className="sr-only">
              Say what and when, like "call mom tomorrow 5pm".
            </DrawerDescription>
            {body}
          </div>
        </DrawerContent>
      </DrawerPrimitive.VirtualKeyboardProvider>
    </Drawer>
  ) : (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-5 sm:max-w-lg">
        <div className="pr-8">
          <DialogTitle className="text-xl font-extrabold tracking-tight">
            New revision
          </DialogTitle>
          <DialogDescription className="sr-only">
            Say what and when, like "call mom tomorrow 5pm".
          </DialogDescription>
        </div>
        {body}
      </DialogContent>
    </Dialog>
  );
}
