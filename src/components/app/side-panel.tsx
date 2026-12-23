"use client";

import { XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";

/**
 * A panel that opens over the page: a right-side sheet on desktop, a bottom
 * sheet on phones. An eyebrow and a title over content that scrolls on its
 * own; focus, Escape and swipe come from Base UI.
 */
export function SidePanel({
  open,
  onOpenChange,
  eyebrow,
  title,
  description,
  className,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eyebrow?: string;
  title: string;
  /** For screen readers; the panel's contents show the rest. */
  description: string;
  /** On the content; set the section's `hue-*` here. */
  className?: string;
  children: React.ReactNode;
}) {
  const isMobile = useIsMobile();
  const close = (
    <Button
      variant="ghost"
      size="icon"
      className="size-11 shrink-0 text-muted-foreground"
    >
      <XIcon aria-hidden="true" className="size-5" />
      <span className="sr-only">Close</span>
    </Button>
  );
  const heading = (Title: typeof SheetTitle | typeof DrawerTitle) => (
    <div className="min-w-0 flex-1">
      {eyebrow ? (
        <p className="truncate text-[0.625rem] font-extrabold tracking-wide text-muted-foreground uppercase">
          {eyebrow}
        </p>
      ) : null}
      <Title className="mt-1 text-2xl/tight font-extrabold tracking-tight">
        {title}
      </Title>
    </div>
  );
  const body = (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-5 pb-[max(--spacing(6),env(safe-area-inset-bottom))] md:px-7">
      {children}
    </div>
  );

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange} showSwipeHandle>
        <DrawerContent className={cn("rounded-t-3xl", className)}>
          <div className="flex items-center gap-2 px-5 pt-2 pb-4">
            {heading(DrawerTitle)}
            <DrawerClose render={close} />
          </div>
          <DrawerDescription className="sr-only">
            {description}
          </DrawerDescription>
          {body}
        </DrawerContent>
      </Drawer>
    );
  }
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        showCloseButton={false}
        className={cn("w-full gap-0 sm:max-w-md", className)}
      >
        <div className="flex items-center gap-2 px-7 pt-7 pb-5">
          {heading(SheetTitle)}
          <SheetClose render={close} />
        </div>
        <SheetDescription className="sr-only">{description}</SheetDescription>
        {body}
      </SheetContent>
    </Sheet>
  );
}
