"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { clearAllPanelValues } from "@/components/app/panel-store";
import { forgetReviewSettings } from "@/components/reminders/use-review-settings";
import { toast } from "@/components/ui/toast";
import { identifyForAnalytics } from "@/lib/analytics-identify";
import { signOut } from "@/lib/auth-client";
import { forgetSignedInData } from "@/lib/device-data";

/**
 * Signs out, forgets what this browser kept about the account, and goes
 * to the login page. Shared by the account menu, Settings → Account and the phone More
 * sheet.
 */
export function useSignOut() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function run() {
    startTransition(async () => {
      try {
        const { error } = await signOut();
        if (error) {
          toast.failed("Couldn't sign out", error);
          return;
        }
      } catch (error) {
        toast.failed("Couldn't sign out", error);
        return;
      }
      identifyForAnalytics(null);
      forgetSignedInData();
      clearAllPanelValues();
      forgetReviewSettings();
      router.replace("/login");
      router.refresh();
    });
  }

  return { signOut: run, pending };
}
