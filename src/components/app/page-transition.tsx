"use client";

import { usePathname } from "next/navigation";
import { ViewTransition } from "react";

/** "/app/reminders/calendar" → "/app/reminders": the section a page belongs to. */
function sectionOf(pathname: string) {
  return pathname.split("/").slice(0, 3).join("/");
}

/**
 * Moving between sections (Home → Revise → Assistant) lets the old page step back
 * and the new one rise into place (`.page` in globals.css). Keyed by section,
 * not path, so moving inside Revise keeps the list mounted, and a
 * refresh after a save never animates.
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition
      key={sectionOf(usePathname())}
      enter="page"
      exit="page"
      default="none"
    >
      {children}
    </ViewTransition>
  );
}
