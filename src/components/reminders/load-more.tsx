"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { REMINDERS_PAGE } from "@/lib/reminder-repeat";

/**
 * More rows, a page at a time: the button, or scrolling near it, asks the
 * page for more with `?count=` (upcoming) or `?done=` (completed). Keyed by
 * the rows shown, so it mounts again after each page and keeps loading while
 * the end of the list is still on screen.
 */
export function LoadMore({ param }: { param: "done" }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const sentinel = useRef<HTMLDivElement>(null);
  const count = Number(params.get(param)) || REMINDERS_PAGE;

  function load() {
    if (pending) return;
    const next = new URLSearchParams(params);
    next.set(param, String(count + REMINDERS_PAGE));
    startTransition(() =>
      router.replace(`${pathname}?${next}`, { scroll: false }),
    );
  }

  // Scrolling to the end loads the next page by itself.
  const loadRef = useRef(load);
  loadRef.current = load;
  useEffect(() => {
    const node = sentinel.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) loadRef.current();
      },
      { rootMargin: "200px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={sentinel} className="flex justify-center">
      <output className="sr-only">{pending ? "Loading more…" : ""}</output>
      <Button
        type="button"
        variant="outline"
        className="h-10 md:h-9"
        disabled={pending}
        onClick={load}
      >
        {pending ? <Spinner data-icon="inline-start" /> : null}
        Load more
      </Button>
    </div>
  );
}
