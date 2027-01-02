import { redirect } from "next/navigation";
import { getCycleHome, listCycleShares } from "@/lib/cycle-shares";
import { getCurrentUser } from "@/lib/session";
import { CycleNav } from "./cycle-nav";
import { CyclePersonSwitcher } from "./cycle-person-switcher";
import { CycleTimeZone } from "./cycle-time-zone";

/**
 * Checks Cycle visibility behind `<Suspense>` in the Cycle layout so accounts
 * without Cycle access redirect to `/app` before rendering the Cycle header,
 * tabs or page content. Order: the large section title, the person tile
 * (whose cycle every tab shows), then the tabs as a segmented control.
 */
export async function CycleChrome({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  const home = await getCycleHome(user.id);
  if (!home.visible) redirect("/app");

  const myShares = home.ownTracking ? await listCycleShares(user.id) : [];

  return (
    <>
      {home.ownTracking ? <CycleTimeZone /> : null}
      <div className="flex flex-col gap-4">
        <h1 className="text-[2.125rem]/tight font-extrabold tracking-tight sm:text-[2.5rem]/tight">
          Cycle
        </h1>
        <CyclePersonSwitcher
          currentUser={{
            id: user.id,
            name: user.name,
            email: user.email,
            image: user.image ?? null,
          }}
          ownTracking={home.ownTracking}
          sharedWithMe={home.sharedWithMe}
          sharingCount={myShares.length}
        />
        <CycleNav
          currentUserId={user.id}
          ownTracking={home.ownTracking}
          defaultOwnerId={home.defaultOwnerId}
        />
      </div>
      <div className="min-w-0 flex-1">{children}</div>
    </>
  );
}
