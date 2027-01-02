import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { AuthFormSkeleton } from "@/components/auth/auth-form-skeleton";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { turnstileSiteKey } from "@/lib/app-settings";

export const metadata: Metadata = { title: "Set your password" };

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<AuthFormSkeleton fields={1} />}>
      <Recovery />
    </Suspense>
  );
}

async function Recovery() {
  await connection();
  return <ResetPasswordForm siteKey={turnstileSiteKey()} />;
}
