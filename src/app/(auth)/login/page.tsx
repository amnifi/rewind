import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { ForgetOnSignedOut } from "@/components/app/sign-out-button";
import { AuthFormSkeleton } from "@/components/auth/auth-form-skeleton";
import { LoginForm } from "@/components/auth/login-form";
import {
  isGoogleEnabled,
  isSignupEnabled,
  turnstileSiteKey,
} from "@/lib/app-settings";
import { notesSignInEnabled } from "@/lib/notes-oauth";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
  return (
    <>
      <ForgetOnSignedOut />
      <Suspense fallback={<AuthFormSkeleton fields={2} />}>
        <Login />
      </Suspense>
    </>
  );
}

async function Login() {
  // Settings are read per request, not baked in at build time.
  await connection();
  return (
    <LoginForm
      turnstileSiteKey={turnstileSiteKey()}
      signupEnabled={await isSignupEnabled()}
      googleEnabled={isGoogleEnabled()}
      notesEnabled={notesSignInEnabled}
    />
  );
}
