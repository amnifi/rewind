import { Skeleton } from "@/components/ui/skeleton";

/** Placeholder for the login and sign-up forms while their settings load. */
export function AuthFormSkeleton({ fields }: { fields: number }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="mb-4 flex flex-col gap-2.5">
        <Skeleton className="h-3.5 w-20 rounded-full" />
        <Skeleton className="h-10 w-56 max-w-full" />
        <Skeleton className="h-4 w-64 max-w-full" />
      </div>
      {Array.from({ length: fields }, (_, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
        <div key={index} className="flex flex-col gap-2">
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-11 w-full rounded-xl" />
        </div>
      ))}
      <Skeleton className="mt-2 h-11 w-full rounded-full" />
    </div>
  );
}
