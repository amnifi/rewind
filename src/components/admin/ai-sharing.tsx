"use client";

import { UsersIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { updateAiShared } from "@/app/app/admin/actions";
import { failureText } from "@/components/app/inline-error";
import {
  SettingsCard,
  SettingsRow,
} from "@/components/settings/settings-panels";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";

/** Whether people without their own AI setup fall back to the server's. */
export function AiSharing({ shared }: { shared: boolean }) {
  const [enabled, setEnabled] = useState(shared);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function toggle(next: boolean) {
    setEnabled(next);
    setError(null);
    startTransition(async () => {
      try {
        await updateAiShared(next);
        toast.success(next ? "AI sharing turned on" : "AI sharing turned off");
      } catch (error) {
        setEnabled(!next);
        setError(failureText("Couldn't change AI sharing", error));
      }
    });
  }

  return (
    <SettingsCard>
      <SettingsRow
        icon={UsersIcon}
        title="Share with everyone"
        description="People who haven't added their own API key use these models, and people without their own SearXNG use this web search. Their own settings always come first."
        error={error}
      >
        {pending ? <Spinner /> : null}
        <Switch
          aria-label="Share AI settings with everyone"
          checked={enabled}
          disabled={pending}
          onCheckedChange={toggle}
        />
      </SettingsRow>
    </SettingsCard>
  );
}
