"use client";

import { VenetianMaskIcon } from "lucide-react";
import { useState } from "react";
import { failureText, InlineError } from "@/components/app/inline-error";
import { IconTile } from "@/components/brand/primitives";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { authClient } from "@/lib/auth-client";

/** Shown while an admin is acting as another user. */
export function ImpersonationBanner({ name }: { name: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function stop() {
    setPending(true);
    setError(null);
    try {
      const { error } = await authClient.admin.stopImpersonating();
      if (error) {
        setError(failureText("Couldn't stop impersonating", error));
        setPending(false);
        return;
      }
    } catch (error) {
      setError(failureText("Couldn't stop impersonating", error));
      setPending(false);
      return;
    }
    window.location.href = "/app/admin";
  }

  return (
    <section
      aria-label="Impersonation"
      className="flex items-center gap-3 border-b border-b-warning/40 bg-background px-4 py-2 text-sm shadow-[inset_3px_0_0_var(--warning)] sm:px-6"
    >
      <IconTile icon={VenetianMaskIcon} tone="warning" size="xs" />
      <div className="min-w-0 flex-1">
        <p className="truncate">
          Viewing as <span className="font-bold">{name}</span>
        </p>
        <InlineError message={error} className="text-xs" />
      </div>
      <Button
        variant="outline"
        size="sm"
        className="h-10 shrink-0 md:h-8"
        disabled={pending}
        onClick={stop}
      >
        {pending && <Spinner />}
        Stop viewing
        <span className="sr-only"> as {name}</span>
      </Button>
    </section>
  );
}
