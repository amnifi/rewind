import { Suspense } from "react";
import { CycleChrome } from "@/components/cycles/cycle-header-data";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Shared layout for the Cycle section (`/app/cycle`, `/app/cycle/calendar`,
 * `/app/cycle/history`, `/app/cycle/insights`). Brings its own section
 * header, the person tile (whose cycle every tab shows) and top tabs behind
 * a visibility check, beside the sidebar, which drops the workspace switcher here.
 */
export default function CycleLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 pt-5 sm:px-6 sm:pt-8 lg:px-8">
      <Suspense fallback={<CycleChromeSkeleton />}>
        <CycleChrome>{children}</CycleChrome>
      </Suspense>
    </div>
  );
}

function CycleChromeSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-10 w-32 sm:h-12" />
      <Skeleton className="h-15 w-full rounded-3xl" />
      <Skeleton className="h-12 w-full rounded-full md:h-10 md:w-md" />
    </div>
  );
}
