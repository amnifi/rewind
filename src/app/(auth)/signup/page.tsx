import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ForgetOnSignedOut } from "@/components/app/sign-out-button";
import { AuthHeader } from "@/components/auth/auth-fields";
import { AuthFormSkeleton } from "@/components/auth/auth-form-skeleton";
import { SignupForm } from "@/components/auth/signup-form";
import { Button } from "@/components/ui/button";
import {
  isGoogleEnabled,
  isSignupEnabled,
  turnstileSiteKey,
} from "@/lib/app-settings";
import { notesSignInEnabled } from "@/lib/notes-oauth";

export const metadata: Metadata = { title: "Sign up" };

export default function SignupPage() {
  return (
    <>
      <ForgetOnSignedOut />
      <Suspense fallback={<AuthFormSkeleton fields={3} />}>
        <Signup />
      </Suspense>
    </>
  );
}

async function Signup() {
  // Settings are read per request, not baked in at build time.
  await connection();
  if (!(await isSignupEnabled())) {
    return (
      <>
        <AuthHeader
          eyebrow="Sign up"
          title="Sign-up is closed"
          description="New accounts are turned off on this server. Ask an admin to add you."
        />
        <Button
          size="lg"
          className="w-full"
          variant="outline"
          nativeButton={false}
          render={<Link href="/login" />}
        >
          Back to log in
        </Button>
      </>
    );
  }
  return (
    <SignupForm
      turnstileSiteKey={turnstileSiteKey()}
      googleEnabled={isGoogleEnabled()}
      notesEnabled={notesSignInEnabled}
    />
  );
}
