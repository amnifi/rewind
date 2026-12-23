"use client";

import { RotateCwIcon } from "lucide-react";
import { useEffect } from "react";
import { errorActionClass } from "@/components/error-state";
import { Button } from "@/components/ui/button";

/**
 * This page holds no edits, so it is safe to reload once the connection is
 * back. The app shell turns that off globally to protect unsaved work.
 */
export function ReloadOnOnline() {
  useEffect(() => {
    const reload = () => window.location.reload();
    window.addEventListener("online", reload);
    return () => window.removeEventListener("online", reload);
  }, []);

  return (
    <Button
      className={errorActionClass}
      onClick={() => window.location.reload()}
    >
      <RotateCwIcon />
      Try again
    </Button>
  );
}
