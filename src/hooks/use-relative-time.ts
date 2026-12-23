"use client";

import { format } from "date-fns";
import { useEffect, useState } from "react";
import { useDateFormat } from "@/components/use-date-format";

/** "12 min ago", computed after mount so server and client markup agree. */
export function useRelativeTime(iso: string | null | undefined) {
  const f = useDateFormat();
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    if (!iso) return;
    const render = () => {
      const seconds = Math.max(
        0,
        (Date.now() - new Date(iso).getTime()) / 1000,
      );
      if (seconds < 60) return "just now";
      const minutes = Math.floor(seconds / 60);
      if (minutes < 60) return `${minutes} min ago`;
      const hours = Math.floor(minutes / 60);
      if (hours < 24) return `${hours} h ago`;
      const days = Math.floor(hours / 24);
      if (days < 7) return `${days} d ago`;
      return format(new Date(iso), f.dayMonthYear);
    };
    setText(render());
    const timer = window.setInterval(() => setText(render()), 30_000);
    return () => window.clearInterval(timer);
  }, [iso, f]);
  return text;
}
