"use client";

import { ArrowRightIcon, CheckIcon } from "lucide-react";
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
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { signUp } from "@/lib/auth-client";
import {
  authSwitchHref,
  continueAfterAuth,
  pendingNextPath,
} from "@/lib/auth-redirect";
import { cn } from "@/lib/utils";

export function SignupForm({
  turnstileSiteKey,
  googleEnabled,
  notesEnabled,
}: {
  turnstileSiteKey: string | null;
  googleEnabled: boolean;
  notesEnabled: boolean;
}) {
  const router = useRouter();
  const turnstile = useTurnstile(turnstileSiteKey);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // Sign-up signs no one in until the email is verified.
  const [sentTo, setSentTo] = useState<string | null>(null);
  const inBrowser = useInBrowser();
  const nameRef = useRef<HTMLInputElement>(null);
  const errorId = useId();
  useGoogleError(setError);
  const [passwordLength, setPasswordLength] = useState(0);
  const longEnough = passwordLength >= 8;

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

    const email = String(form.get("email"));
    const { data, error } = await signUp.email({
      name: String(form.get("name")),
      email,
      password: String(form.get("password")),
      // The emailed link keeps a pending invitation or agent approval.
      callbackURL: pendingNextPath() ?? "/app",
      fetchOptions: { headers: turnstile.headers },
    });
    turnstile.reset();

    if (error) {
      setError(error.message ?? "Could not sign up");
      setPending(false);
      nameRef.current?.focus();
      return;
    }

    if (!data.token) {
      setSentTo(email);
      setPending(false);
      return;
    }
    continueAfterAuth(data, router);
  }

  if (sentTo) {
    return (
      <>
        <AuthHeader
          eyebrow="Sign up"
          title="Verify your email"
          description={`A link was sent to ${sentTo}. Open it to start using Rewind, or ask an admin to verify your account.`}
        />
        <Button
          size="lg"
          variant="outline"
          className="w-full"
          render={<Link href={authSwitchHref("/login")} />}
          nativeButton={false}
        >
          Back to log in
        </Button>
      </>
    );
  }

  return (
    <>
      <AuthHeader
        eyebrow="Sign up"
        title="Create your account"
        description="Start writing in less than a minute."
      />
      {googleEnabled || notesEnabled ? (
        <>
          <div className="flex flex-col gap-2">
            {googleEnabled ? <GoogleButton signUp onError={setError} /> : null}
            {notesEnabled ? (
              <ContinueWithNotes signUp onError={setError} />
            ) : null}
          </div>
          <AuthDivider />
        </>
      ) : null}
      <form onSubmit={handleSubmit}>
        <FieldGroup className="gap-4">
          <AuthError id={errorId} message={error} />
          <Field>
            <FieldLabel htmlFor="name">Name</FieldLabel>
            <Input
              id="name"
              ref={nameRef}
              name="name"
              autoComplete="name"
              aria-describedby={error ? errorId : undefined}
              placeholder="Ada Lovelace"
              className="h-11"
              required
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="email">Email</FieldLabel>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              spellCheck={false}
              aria-describedby={error ? errorId : undefined}
              placeholder="you@example.com"
              className="h-11"
              required
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="password">Password</FieldLabel>
            <PasswordInput
              id="password"
              name="password"
              autoComplete="new-password"
              minLength={8}
              aria-describedby={
                error ? `password-hint ${errorId}` : "password-hint"
              }
              onChange={(event) => setPasswordLength(event.target.value.length)}
              required
            />
            <FieldDescription
              id="password-hint"
              className={cn(
                "flex items-center gap-1.5 transition-colors",
                longEnough && "text-success",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "grid size-4 shrink-0 place-items-center rounded-full border transition-colors",
                  longEnough
                    ? "border-success bg-success text-background"
                    : "border-border",
                )}
              >
                {longEnough ? (
                  <CheckIcon className="size-3 animate-check" />
                ) : null}
              </span>
              At least 8 characters
            </FieldDescription>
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
            {pending ? "Creating account…" : "Create account"}
            {pending ? null : <ArrowRightIcon data-icon="inline-end" />}
          </Button>
        </FieldGroup>
      </form>
      <p className="mt-8 border-t pt-6 text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link
          href={inBrowser ? authSwitchHref("/login") : "/login"}
          className="rounded-sm font-bold text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/40"
        >
          Log in
        </Link>
      </p>
    </>
  );
}
