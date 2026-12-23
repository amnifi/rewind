import {
  BellIcon,
  BellRingIcon,
  type LucideIcon,
  SparklesIcon,
} from "lucide-react";
import Link from "next/link";
import { AuthHero } from "@/components/auth/auth-hero";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { PRIVACY_URL, TERMS_URL } from "@/lib/policies";
import { cn } from "@/lib/utils";

const places: { label: string; icon: LucideIcon; className: string }[] = [
  {
    label: "Remember things",
    icon: BellIcon,
    className: "border-reminders/25 bg-reminders/10 text-reminders",
  },
  {
    label: "Get nudged",
    icon: BellRingIcon,
    className: "border-reminders/25 bg-reminders/10 text-reminders",
  },
  {
    label: "AI assistant",
    icon: SparklesIcon,
    className: "border-assistant/25 bg-assistant/10 text-assistant",
  },
];

/** Hand-drawn coral underline under the second headline line. */
function Squiggle() {
  return (
    <svg
      viewBox="0 0 220 14"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="absolute inset-x-0 -bottom-2.5 h-3.5 w-full"
    >
      <path
        d="M3 9c22-8 40-8 58 0s36 8 54 0 38-8 56 0 30 7 46-1"
        className="animate-draw fill-none stroke-coral [--draw-length:1] [animation-delay:300ms]"
        strokeWidth="4.5"
        strokeLinecap="round"
        pathLength={1}
        strokeDasharray={1}
      />
    </svg>
  );
}

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-1 bg-background">
      <div className="flex w-full flex-col px-4 py-5 pt-[max(--spacing(5),env(safe-area-inset-top))] sm:px-8 sm:py-6 lg:w-[34rem] lg:flex-none lg:border-r lg:px-14 lg:py-10 xl:w-[38rem]">
        <header className="flex items-center justify-between gap-3">
          <Link
            href="/"
            aria-label="Rewind home"
            className="rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
          >
            <Logo />
          </Link>
          <ThemeToggle />
        </header>
        <main className="flex flex-1 flex-col justify-center py-10">
          <div className="mx-auto w-full max-w-sm lg:mx-0">{children}</div>
        </main>
        <footer className="flex flex-wrap items-center gap-x-2 gap-y-1 pb-[env(safe-area-inset-bottom)] text-xs text-muted-foreground">
          <span className="font-bold text-foreground">Open source</span>
          <span aria-hidden="true" className="size-1 rounded-full bg-lime" />
          <span>Revisions on a schedule that fits you</span>
          {(TERMS_URL || PRIVACY_URL) && (
            <nav aria-label="Policies" className="ms-auto flex gap-3">
              {TERMS_URL && (
                <a
                  href={TERMS_URL}
                  className="underline-offset-4 hover:text-foreground hover:underline"
                >
                  Terms
                </a>
              )}
              {PRIVACY_URL && (
                <a
                  href={PRIVACY_URL}
                  className="underline-offset-4 hover:text-foreground hover:underline"
                >
                  Privacy
                </a>
              )}
            </nav>
          )}
        </footer>
      </div>

      <aside className="relative hidden min-w-0 flex-1 flex-col justify-center gap-10 overflow-hidden px-12 py-12 lg:flex xl:px-20">
        <div className="max-w-xl animate-rise">
          <p className="text-xs font-extrabold tracking-wide text-primary uppercase">
            Revisions that remind you
          </p>
          <h2 className="mt-3 text-5xl/[1.05] font-black tracking-tight text-foreground xl:text-6xl/[1.02]">
            Remember it once.
            <br />
            <span className="relative inline-block text-primary">
              Revise it on time.
              <Squiggle />
            </span>
          </h2>
          <p className="mt-6 max-w-md text-base/relaxed text-muted-foreground">
            Add what you want to remember, get nudged when it is due, and review
            it again on a schedule. Snooze or mark it done in a tap.
          </p>
          <ul className="mt-6 flex flex-wrap gap-2">
            {places.map((place) => (
              <li
                key={place.label}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm font-bold",
                  place.className,
                )}
              >
                <place.icon className="size-4" aria-hidden="true" />
                {place.label}
              </li>
            ))}
          </ul>
        </div>
        <AuthHero className="max-w-[36rem] animate-pop self-center xl:max-w-[40rem]" />
      </aside>
    </div>
  );
}
