import { FileQuestionMarkIcon, HouseIcon } from "lucide-react";
import Link from "next/link";
import { ErrorState, errorActionClass } from "@/components/error-state";
import { Button } from "@/components/ui/button";

// Shown inside the app shell when a page calls notFound().
export default function AppNotFound() {
  return (
    <div className="flex flex-1 items-center px-4 py-12 sm:px-6 lg:px-8">
      <title>Not found · Rewind</title>
      <ErrorState
        icon={FileQuestionMarkIcon}
        tone="violet"
        code="404"
        title="Nothing here"
        description="This page doesn't exist, or you don't have access to it."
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
    </div>
  );
}
