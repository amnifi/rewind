"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import {
  AuthError,
  AuthHeader,
  PasswordInput,
} from "@/components/auth/auth-fields";
import { AuthFormSkeleton } from "@/components/auth/auth-form-skeleton";
import { TurnstileWidget, useTurnstile } from "@/components/auth/turnstile";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { authClient } from "@/lib/auth-client";

export function ResetPasswordForm({ siteKey }: { siteKey: string | null }) {
  const [token, setToken] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errorId = useId();
  const turnstile = useTurnstile(siteKey);

  useEffect(() => {
    const fragment = window.location.hash.slice(1);
    setToken((current) => current ?? fragment);
    if (fragment)
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname,
      );
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || token === null) return;
    if (!token && !turnstile.ready) {
      setError("Complete the security check first.");
      return;
    }
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    try {
      const { error } = token
        ? await authClient.resetPassword({
            token,
            newPassword: String(form.get("password")),
          })
        : await authClient.requestPasswordReset({
            email: String(form.get("email")).trim(),
            fetchOptions: { headers: turnstile.headers },
          });
      if (error?.code === "INVALID_TOKEN") {
        setToken("");
        setError(
          "This link has expired or was already used. Request a new one.",
        );
      } else if (error) {
        setError(error.message ?? "Please try again.");
      } else {
        setDone(true);
      }
    } catch {
      setError("Could not reach Rewind. Check your connection and try again.");
    } finally {
      if (!token) turnstile.reset();
      setPending(false);
    }
  }

  if (token === null) return <AuthFormSkeleton fields={1} />;

  return (
    <>
      {done ? (
        <div role="status">
          <AuthHeader
            title={token ? "Password saved" : "Check your email"}
            description={
              token
                ? "Your sessions have been signed out. Log in with your new password."
                : "If you have an account, you’ll receive a link to set your password. It expires in 30 minutes. Check spam or contact your site admin if it doesn’t arrive."
            }
          />
        </div>
      ) : (
        <>
          <AuthHeader
            title="Set your password"
            description={
              token
                ? "Use at least 8 characters. Saving your password signs you out on all devices."
                : "Enter the email address you used to sign in, even if you’ve never set a password."
            }
          />
          <form onSubmit={submit} className="flex flex-col gap-4">
            <AuthError id={errorId} message={error} />
            {token ? (
              <Field>
                <FieldLabel htmlFor="password">New password</FieldLabel>
                <PasswordInput
                  id="password"
                  name="password"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={128}
                  required
                  aria-describedby={error ? errorId : undefined}
                />
              </Field>
            ) : (
              <>
                <Field>
                  <FieldLabel htmlFor="email">Email</FieldLabel>
                  <Input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    spellCheck={false}
                    required
                    className="h-11"
                    aria-describedby={error ? errorId : undefined}
                  />
                </Field>
                <TurnstileWidget
                  {...turnstile.widgetProps}
                  onError={() =>
                    setError("The security check failed. Try again.")
                  }
                />
              </>
            )}
            <Button type="submit" size="lg" disabled={pending}>
              {pending ? <Spinner /> : null}
              {token ? "Save password" : "Email me a link"}
            </Button>
          </form>
        </>
      )}
      <Button
        className="mt-3 min-h-10 w-full"
        variant="outline"
        nativeButton={false}
        render={<Link href="/login" />}
      >
        Back to log in
      </Button>
    </>
  );
}
