"use client"; // Error boundaries must be Client Components

import { HouseIcon, RotateCwIcon, TriangleAlertIcon } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import {
  ErrorScreen,
  ErrorState,
  errorActionClass,
  errorDigest,
} from "@/components/error-state";
import { Button } from "@/components/ui/button";

export default function RootError({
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
    <ErrorScreen>
      <title>Something went wrong · Rewind</title>
      <ErrorState
        icon={TriangleAlertIcon}
        tone="destructive"
        code="Error"
        title="Something went wrong"
        description="An unexpected error stopped this page from loading. Try again, or head back home."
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
    </ErrorScreen>
  );
}
