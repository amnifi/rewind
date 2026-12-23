"use client"; // Error boundaries must be Client Components

import { HouseIcon, RotateCwIcon, TriangleAlertIcon } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import {
  ErrorState,
  errorActionClass,
  errorDigest,
} from "@/components/error-state";
import { Button } from "@/components/ui/button";

// Renders inside the app shell, so the sidebar and nav stay usable.
export default function AppError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex flex-1 items-center px-4 py-12 sm:px-6 lg:px-8">
      <title>Something went wrong · Rewind</title>
      <ErrorState
        icon={TriangleAlertIcon}
        tone="destructive"
        code="Error"
        title="Something went wrong"
        description="This page failed to load. Your revisions are safe. Try again, or head back home."
        digest={errorDigest(error)}
        actions={
          <>
            <Button className={errorActionClass} onClick={() => retry()}>
              <RotateCwIcon />
              Try again
            </Button>
            <Button
              variant="outline"
              nativeButton={false}
              className={errorActionClass}
              render={<Link href="/app" />}
            >
              <HouseIcon />
              Go to home
            </Button>
          </>
        }
      />
    </div>
  );
}
