"use client";

import { type LucideIcon, TriangleAlertIcon } from "lucide-react";
import { unstable_rethrow } from "next/navigation";
import { useState } from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { errorMessage } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

/**
 * Controlled "are you sure?" dialog. `onConfirm` returns an error message to
 * keep the dialog open and show it, or nothing to close.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel = "Cancel",
  destructive = true,
  icon,
  onConfirm,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  /** The tile beside the title; a warning sign for destructive ones. */
  icon?: LucideIcon;
  onConfirm: () => Promise<string | undefined>;
  /** Extra content, e.g. a confirmation field, below the description. */
  children?: React.ReactNode;
}) {
  const [pending, setPending] = useState(false);
  const Icon = icon ?? (destructive ? TriangleAlertIcon : null);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setPending(true);
    setError(null);
    let message: string | undefined;
    try {
      message = await onConfirm();
    } catch (error) {
      unstable_rethrow(error);
      message = errorMessage(error) ?? "Something went wrong. Try again.";
    } finally {
      setPending(false);
    }
    if (message) {
      setError(message);
      return;
    }
    onOpenChange(false);
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setError(null);
        onOpenChange(next);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          {Icon ? (
            <AlertDialogMedia
              className={
                destructive
                  ? "bg-destructive/12 text-destructive ring-1 ring-destructive/20 ring-inset"
                  : undefined
              }
            >
              <Icon className="size-5 fill-current/15" />
            </AlertDialogMedia>
          ) : null}
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
          {error ? (
            <p
              role="alert"
              className="w-full rounded-xl border border-destructive/30 px-3 py-2 text-sm font-medium text-destructive"
            >
              {error}
            </p>
          ) : null}
        </AlertDialogHeader>
        {children}
        <AlertDialogFooter>
          <AlertDialogCancel className="h-10 md:h-9">
            {cancelLabel}
          </AlertDialogCancel>
          <Button
            variant={destructive ? "destructive" : "default"}
            className={cn(
              "h-10 md:h-9",
              // Solid red: the one step that can't be taken back.
              destructive &&
                "bg-destructive text-white hover:bg-destructive/90 dark:bg-destructive dark:text-background dark:hover:bg-destructive/90",
            )}
            disabled={pending}
            onClick={confirm}
          >
            {pending && <Spinner data-icon="inline-start" />}
            {confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
