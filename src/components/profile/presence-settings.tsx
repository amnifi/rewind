"use client";

import { RadioIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { updateShowOnline } from "@/app/app/presence-actions";
import { failureText } from "@/components/app/inline-error";
import {
  SettingsCard,
  SettingsRow,
} from "@/components/settings/settings-panels";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";

/** Whether teammates see when you're online and when you were last here. */
export function PresenceSettings({ showOnline }: { showOnline: boolean }) {
  const [enabled, setEnabled] = useState(showOnline);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function toggle(next: boolean) {
    setEnabled(next);
    setError(null);
    startTransition(async () => {
      try {
        await updateShowOnline(next);
        toast.success(
          next
            ? "Teammates can see when you're online"
            : "Online status hidden",
        );
      } catch (error) {
        setEnabled(!next);
        setError(failureText("Couldn't change your online status", error));
      }
    });
  }

  return (
    <SettingsCard>
      <SettingsRow
        icon={RadioIcon}
        tone="success"
        title="Show when I'm online"
        description="Teammates see an online dot and when you were last here. Server admins always can."
        error={error}
      >
        {pending ? <Spinner /> : null}
        <Switch
          aria-label="Show when I'm online"
          checked={enabled}
          disabled={pending}
          onCheckedChange={toggle}
        />
      </SettingsRow>
    </SettingsCard>
  );
}
