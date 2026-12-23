import { CompassIcon, HouseIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  ErrorScreen,
  ErrorState,
  errorActionClass,
} from "@/components/error-state";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <ErrorScreen>
      <ErrorState
        icon={CompassIcon}
        tone="violet"
        code="404"
        title="Page not found"
        description="The link may be broken, or the page may have moved or been deleted."
        actions={
          <Button
            nativeButton={false}
            className={errorActionClass}
            render={<Link href="/app" />}
          >
            <HouseIcon />
            Go to home
          </Button>
        }
      />
    </ErrorScreen>
  );
}
