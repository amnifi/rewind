"use client";

import { StickyNoteIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { signIn } from "@/lib/auth-client";
import { safeNextPath } from "@/lib/auth-redirect";

/**
 * Continue with Notes. With `signUp`, someone new gets an account (the
 * server still refuses while sign-up is off); otherwise only existing
 * accounts sign in. Errors come back as `?error=` on this same page and are
 * read by `useGoogleError`.
 */
export function ContinueWithNotes({
  signUp,
  onError,
}: {
  signUp: boolean;
  onError: (message: string | null) => void;
}) {
  const [pending, setPending] = useState(false);

  async function handleClick() {
    onError(null);
    setPending(true);
    const here = new URL(window.location.href);
    here.searchParams.delete("error");
    here.searchParams.delete("error_description");
    const { error } = await signIn.social({
      provider: "notes",
      callbackURL: safeNextPath(here.searchParams.get("next")) ?? "/app",
      errorCallbackURL: `${here.pathname}${here.search}`,
      requestSignUp: signUp,
    });
    // On success the browser is already on its way to Notes.
    if (error) {
      onError(error.message ?? "Couldn't sign in with Notes");
      setPending(false);
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="lg"
      className="w-full"
      disabled={pending}
      onClick={handleClick}
    >
      {pending ? <Spinner /> : <StickyNoteIcon className="size-4" />}
      Continue with Notes
    </Button>
  );
}
