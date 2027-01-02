"use client";

import { usePathname } from "next/navigation";
import { type ReactNode, useEffect } from "react";
import { identifyForAnalytics } from "@/lib/analytics-identify";

/** Recovery links can carry a token in the URL fragment. Keep third-party
 * scripts off the initial page even before the form clears the fragment. */
export function AnalyticsPerson({
  id,
  children,
}: {
  id: string | null;
  children: ReactNode;
}) {
  const recovery = usePathname() === "/reset-password";
  useEffect(() => {
    if (!recovery) identifyForAnalytics(id);
  }, [id, recovery]);
  return recovery ? null : children;
}
