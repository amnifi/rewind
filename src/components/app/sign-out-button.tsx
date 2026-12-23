"use client";

import { LogOutIcon } from "lucide-react";
import { useEffect } from "react";
import { useSignOut } from "@/components/app/use-sign-out";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { forgetSignedInData } from "@/lib/device-data";
import { cn } from "@/lib/utils";

/** A labelled "Sign out" button for places outside the account menu. */
export function SignOutButton({
  className,
  size = "default",
}: {
  className?: string;
  size?: "default" | "lg";
}) {
  const { signOut, pending } = useSignOut();
  return (
    <Button
      type="button"
      variant="outline"
      size={size}
      disabled={pending}
      onClick={signOut}
      className={cn(
        "hover:border-destructive/40 hover:text-destructive",
        className,
      )}
    >
      {pending ? <Spinner /> : <LogOutIcon data-icon="inline-start" />}
      {pending ? "Signing out…" : "Sign out"}
    </Button>
  );
}

/** Forgets what this browser kept about the last account whenever the
 * login or sign-up page
 * shows: arriving there means nobody is signed in any more, however the
 * session ended (expired, revoked elsewhere, account deleted). */
export function ForgetOnSignedOut() {
  useEffect(() => {
    forgetSignedInData();
  }, []);
  return null;
}
