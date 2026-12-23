import { Suspense } from "react";
import { AdminNav } from "@/components/settings/settings-nav";
import { Skeleton } from "@/components/ui/skeleton";
import { requireAdmin } from "@/lib/session";

/** The Admin area, apart from personal Settings: Users, Server AI and Backups
 * in a segmented control above the page, which brings its own large title. */
export default function AdminLayout({ children }: LayoutProps<"/app/admin">) {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 px-4 pt-4 sm:px-6 md:gap-6 md:pt-8 lg:px-8">
      <Suspense fallback={<AdminChromeSkeleton />}>
        <AdminChrome>{children}</AdminChrome>
      </Suspense>
    </div>
  );
}

async function AdminChrome({ children }: { children: React.ReactNode }) {
  // The tabs stay behind the check too, so non-admins see a plain 404.
  await requireAdmin();
  return (
    <>
      <AdminNav />
      <div className="min-w-0 flex-1">{children}</div>
    </>
  );
}

function AdminChromeSkeleton() {
  return <Skeleton className="h-10 w-72 max-w-full rounded-xl md:h-9" />;
}
