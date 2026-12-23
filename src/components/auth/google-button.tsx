"use client";

import { useEffect, useState } from "react";
import { GoogleMark } from "@/components/brand/google-mark";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { signIn } from "@/lib/auth-client";
import { safeNextPath } from "@/lib/auth-redirect";

/** Copy for the `?error=` codes Better Auth sends back from Google or Notes. */
export function googleErrorMessage(code: string) {
  switch (code) {
    case "account_not_linked":
      return "An account with that email exists but isn't verified yet. Log in with your password, then connect it from Settings > Account.";
    case "signup_disabled":
      return "No account uses that address, and sign-up is turned off. Ask an admin for an account.";
    case "account_already_linked_to_different_user":
      return "That account is already connected to another Rewind account.";
    case "account_unverified":
      return "Your account isn't verified yet. Use the link we emailed you, or ask an admin to verify it.";
    case "access_denied":
      return "Sign-in was cancelled.";
    default:
      return "Something went wrong signing in. Try again.";
  }
}

/** Reads (and clears from the address bar) an error the sign-in provider sent us back with. */
export function useGoogleError(onError: (message: string) => void) {
  useEffect(() => {
    const url = new URL(window.location.href);
    const code = url.searchParams.get("error");
    if (!code) return;
    url.searchParams.delete("error");
    url.searchParams.delete("error_description");
    window.history.replaceState(null, "", url);
    onError(googleErrorMessage(code));
  }, [onError]);
}

/**
 * Continue with Google. With `signUp`, someone new gets an account (the
 * server still refuses while sign-up is off); otherwise only existing
 * accounts sign in. Errors come back as `?error=` on this same page.
 */
export function GoogleButton({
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
      provider: "google",
      callbackURL: safeNextPath(here.searchParams.get("next")) ?? "/app",
      errorCallbackURL: `${here.pathname}${here.search}`,
      requestSignUp: signUp,
    });
    // On success the browser is already on its way to Google.
    if (error) {
      onError(error.message ?? "Couldn't sign in with Google");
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
      {pending ? <Spinner /> : <GoogleMark className="size-4" />}
      Continue with Google
    </Button>
  );
}

/** "or" rule between the Google button and the email form. */
export function AuthDivider() {
  return (
    <div className="my-6 flex items-center gap-3 text-xs font-semibold text-muted-foreground">
      <span className="h-px flex-1 bg-border" />
      or with email
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}
