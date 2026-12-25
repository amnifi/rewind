import {
  SettingsCard,
  SettingsSection,
} from "@/components/settings/settings-panels";
import { siteSettings } from "@/lib/site-settings";

/** What analytics link to the account; nothing on installs that link nothing. */
export async function UsageAnalytics() {
  const { analytics, privacyUrl } = await siteSettings();
  if (!analytics?.linksPeople) return null;
  return (
    <SettingsSection title="Usage analytics">
      <SettingsCard>
        <div className="flex flex-col gap-2 p-4 text-sm text-muted-foreground sm:px-5">
          <p>
            While you're signed in, your use of Rewind may be linked to your
            account: the pages you open, the buttons you click, your device and
            your approximate location. It helps us improve the app, and it's
            deleted with your account.
          </p>
          <p>
            We don't collect the text of your reminders or your cycle data, and
            the Cycle pages aren't tracked at all.
          </p>
          {privacyUrl ? (
            <a
              href={privacyUrl}
              className="w-fit font-medium text-foreground underline underline-offset-4"
            >
              Privacy policy
            </a>
          ) : null}
        </div>
      </SettingsCard>
    </SettingsSection>
  );
}
