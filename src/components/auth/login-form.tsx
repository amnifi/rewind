"use client";

import { ArrowRightIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { useInBrowser } from "@/components/ago";
import {
  AuthError,
  AuthHeader,
  PasswordInput,
} from "@/components/auth/auth-fields";
import { ContinueWithNotes } from "@/components/auth/continue-with-notes";
import {
  AuthDivider,
  GoogleButton,
  useGoogleError,
} from "@/components/auth/google-button";
import { TurnstileWidget, useTurnstile } from "@/components/auth/turnstile";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { signIn } from "@/lib/auth-client";
import {
  authSwitchHref,
  continueAfterAuth,
  pendingNextPath,
} from "@/lib/auth-redirect";

export function LoginForm({
  turnstileSiteKey,
  signupEnabled,
  googleEnabled,
  notesEnabled,
}: {
  turnstileSiteKey: string | null;
  signupEnabled: boolean;
  googleEnabled: boolean;
  notesEnabled: boolean;
}) {
  const router = useRouter();
  const turnstile = useTurnstile(turnstileSiteKey);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const inBrowser = useInBrowser();
  const emailRef = useRef<HTMLInputElement>(null);
  const errorId = useId();
  useGoogleError(setError);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (!turnstile.ready) {
      setError("Complete the security check first.");
      return;
    }
    const form = new FormData(event.currentTarget);
    setError(null);
    setPending(true);

    const { data, error } = await signIn.email({
      email: String(form.get("email")),
      password: String(form.get("password")),
      // An unverified log-in mails a fresh link; it keeps `?next=` too. Left
      // out otherwise, so OAuth sign-ins keep their own redirect.
      callbackURL: pendingNextPath() ?? undefined,
      fetchOptions: { headers: turnstile.headers },
    });
    turnstile.reset();

    if (error) {
      setError(
        error.code === "EMAIL_NOT_VERIFIED"
          ? "Your account isn't verified yet. A new link was emailed to you; an admin can also verify you."
          : (error.message ?? "Could not log in"),
      );
      setPending(false);
      emailRef.current?.focus();
      return;
    }

    continueAfterAuth(data, router);
  }

  return (
    <>
      <AuthHeader
        eyebrow="Log in"
        title="Welcome back"
        description="Sign in to pick up right where you left off."
      />
      {googleEnabled || notesEnabled ? (
        <>
          <div className="flex flex-col gap-2">
            {googleEnabled ? (
              <GoogleButton signUp={signupEnabled} onError={setError} />
            ) : null}
            {notesEnabled ? (
              <ContinueWithNotes signUp={signupEnabled} onError={setError} />
            ) : null}
          </div>
          <AuthDivider />
        </>
      ) : null}
      <form onSubmit={handleSubmit}>
        <FieldGroup className="gap-4">
          <AuthError id={errorId} message={error} />
          <Field>
            <FieldLabel htmlFor="email">Email</FieldLabel>
            <Input
              id="email"
              ref={emailRef}
              name="email"
              type="email"
              autoComplete="email"
              spellCheck={false}
              aria-describedby={error ? errorId : undefined}
              placeholder="you@example.com"
              className="h-11"
              aria-invalid={error ? true : undefined}
              required
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="password">Password</FieldLabel>
            <PasswordInput
              id="password"
              name="password"
              autoComplete="current-password"
              aria-describedby={error ? errorId : undefined}
              aria-invalid={error ? true : undefined}
              required
            />
          </Field>
          <TurnstileWidget
            {...turnstile.widgetProps}
            onError={() => setError("The security check failed. Try again.")}
          />
          <Button
            type="submit"
            size="lg"
            className="mt-2 w-full"
            disabled={pending}
          >
            {pending ? <Spinner /> : null}
            {pending ? "Signing in…" : "Sign in"}
            {pending ? null : <ArrowRightIcon data-icon="inline-end" />}
          </Button>
        </FieldGroup>
      </form>
      {signupEnabled && (
        <p className="mt-8 border-t pt-6 text-center text-sm text-muted-foreground">
          New here?{" "}
          <Link
            href={inBrowser ? authSwitchHref("/signup") : "/signup"}
            className="rounded-sm font-bold text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/40"
          >
            Create an account
          </Link>
        </p>
      )}
    </>
  );
}
