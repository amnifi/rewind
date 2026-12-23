"use client";

import { UserPlusIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { updateSignupEnabled } from "@/app/app/admin/actions";
import { failureText } from "@/components/app/inline-error";
import {
  SettingsCard,
  SettingsRow,
} from "@/components/settings/settings-panels";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";

/** Instance-wide switches for admins. */
export function InstanceSettings({
  signupEnabled,
}: {
  signupEnabled: boolean;
}) {
  const [enabled, setEnabled] = useState(signupEnabled);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function toggle(next: boolean) {
    setEnabled(next);
    setError(null);
    startTransition(async () => {
      try {
        await updateSignupEnabled(next);
        toast.success(next ? "Sign-up turned on" : "Sign-up turned off");
      } catch (error) {
        setEnabled(!next);
        setError(failureText("Couldn't change sign-up", error));
      }
    });
  }

  return (
    <SettingsCard>
      <SettingsRow
        icon={UserPlusIcon}
        title="Allow sign-up"
        description="Anyone can create an account from the sign-up page. When off, only admins can add people."
        error={error}
      >
        {pending ? <Spinner /> : null}
        <Switch
          aria-label="Allow sign-up"
          checked={enabled}
          disabled={pending}
          onCheckedChange={toggle}
        />
      </SettingsRow>
    </SettingsCard>
  );
}
