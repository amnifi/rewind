import { Suspense } from "react";
import { ImpersonationBanner } from "@/components/admin/impersonation-banner";
import { AppHeader } from "@/components/app/app-header";
import { AppRail } from "@/components/app/app-rail";
import { AppSidebar } from "@/components/app/app-sidebar";
import { BottomNav } from "@/components/app/bottom-nav";
import { CommandMenuProvider } from "@/components/app/command-menu";
import { MotionProvider } from "@/components/app/motion-provider";
import {
  NavVisibilityProvider,
  SyncCycleVisibility,
} from "@/components/app/nav-visibility";
import { PageTransition } from "@/components/app/page-transition";
import { PresenceHeartbeat } from "@/components/app/presence-heartbeat";
import { RemindersBadge } from "@/components/app/reminders-badge";
import { UserMenu } from "@/components/app/user-menu";
import { AssistantPanel } from "@/components/assistant/assistant-panel";
import { AssistantProvider } from "@/components/assistant/assistant-provider";
import { OfflineBanner } from "@/components/pwa/offline-banner";
import { PushSync } from "@/components/pwa/push-sync";
import { SidebarProvider } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { getCycleHome } from "@/lib/cycle-shares";
import { dueReminderTimes } from "@/lib/reminders";
import { getCurrentSession, getCurrentUser } from "@/lib/session";
import { getActiveSpace } from "@/lib/space";

/**
 * Chrome shared by every app page. Desktop: the Mac-style sidebar, then the
 * page; ⌘B hides the sidebar and the compact icon rail takes its place. Phones: the top bar
 * and the tab bar, with Settings in the More sheet. Desktop has no top
 * header, so `--header-height` is 0 from `md` up; pages draw their own bars.
 */
export default function AppLayout({ children }: LayoutProps<"/app">) {
  return (
    <SidebarProvider className="[--header-height:calc(--spacing(14)+env(safe-area-inset-top))] md:[--header-height:0px]">
      <a
        href="#main"
        className="sr-only rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground outline-none focus-visible:not-sr-only focus-visible:fixed focus-visible:top-[max(--spacing(3),env(safe-area-inset-top))] focus-visible:left-[max(--spacing(3),env(safe-area-inset-left))] focus-visible:z-50 focus-visible:px-4 focus-visible:py-2 focus-visible:ring-3 focus-visible:ring-ring/40"
      >
        Skip to content
      </a>
      <MotionProvider>
        <NavVisibilityProvider>
          <Suspense fallback={null}>
            <CycleNavVisibility />
          </Suspense>
          <CommandMenuProvider>
            <AssistantProvider>
              <AppRail
                badges={{
                  "/app/reminders": (
                    <Suspense fallback={null}>
                      <DueRemindersBadge />
                    </Suspense>
                  ),
                }}
                userMenu={
                  <Suspense
                    fallback={<Skeleton className="size-10 rounded-full" />}
                  >
                    <CurrentUserMenu variant="rail" />
                  </Suspense>
                }
              />
              {/* Holds the rail's width in the row; the rail itself is fixed. */}
              <div
                aria-hidden="true"
                className="hidden w-(--rail-width) shrink-0 md:block"
              />
              <AppSidebar
                badges={{
                  "/app/reminders": (
                    <Suspense fallback={null}>
                      <DueRemindersBadge className="static ml-auto ring-0" />
                    </Suspense>
                  ),
                }}
                userMenu={
                  <Suspense fallback={<Skeleton className="h-11 rounded-xl" />}>
                    <CurrentUserMenu variant="sidebar" />
                  </Suspense>
                }
              />
              {/* min-w-0: wide children scroll inside their own frame instead of
            pushing the page past the viewport beside the sidebar. */}
              <div className="flex min-w-0 flex-1 flex-col bg-background">
                <AppHeader
                  userMenu={
                    <Suspense
                      fallback={<Skeleton className="size-10 rounded-full" />}
                    >
                      <CurrentUserMenu />
                    </Suspense>
                  }
                />
                <main
                  id="main"
                  tabIndex={-1}
                  className="pb-safe-nav relative flex min-w-0 flex-1 flex-col outline-none md:pb-10"
                >
                  <Suspense>
                    <Impersonation />
                  </Suspense>
                  <OfflineBanner />
                  <PushSync />
                  <PresenceHeartbeat />
                  <PageTransition>{children}</PageTransition>
                </main>
              </div>
              <AssistantPanel />
              <BottomNav
                badges={{
                  "/app/reminders": (
                    <Suspense fallback={null}>
                      <DueRemindersBadge className="right-1" />
                    </Suspense>
                  ),
                }}
              />
            </AssistantProvider>
          </CommandMenuProvider>
        </NavVisibilityProvider>
      </MotionProvider>
    </SidebarProvider>
  );
}

async function CurrentUserMenu({
  variant,
}: {
  variant?: "avatar" | "rail" | "sidebar";
}) {
  const { name, email, image } = await getCurrentUser();
  return <UserMenu user={{ name, email, image }} variant={variant} />;
}

async function CycleNavVisibility() {
  const user = await getCurrentUser();
  const { visible, ownTracking } = await getCycleHome(user.id);
  return <SyncCycleVisibility visible={visible} ownTracking={ownTracking} />;
}

async function Impersonation() {
  const { session, user } = await getCurrentSession();
  return session.impersonatedBy ? (
    <ImpersonationBanner name={user.name} />
  ) : null;
}

/** Reminders overdue or due today, in the active space. */
async function DueRemindersBadge({ className }: { className?: string }) {
  const [user, space] = await Promise.all([getCurrentUser(), getActiveSpace()]);
  // A day and a bit ahead covers the end of today in any zone, DST included.
  const before = new Date(Date.now() + 26 * 60 * 60 * 1000);
  const times = await dueReminderTimes(user.id, space, before);
  return <RemindersBadge times={times} className={className} />;
}
