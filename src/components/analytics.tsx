import Script from "next/script";
import { AnalyticsPerson } from "@/components/analytics-person";
import { analyticsPersonId } from "@/lib/session";
import { siteSettings } from "@/lib/site-settings";

/**
 * Never tracked: opening the Cycle pages can say something about a person's
 * health, whatever is on them.
 */
const UNTRACKED = "/app/cycle";

/**
 * The install's own analytics script, if it sets one. It must never get
 * `data-record-text`: titles and button labels here quote private content.
 */
export async function Analytics() {
  const { analytics } = await siteSettings();
  if (!analytics) return null;
  const person = analytics.linksPeople ? await analyticsPersonId() : null;
  return (
    <AnalyticsPerson id={person}>
      <Script
        src={analytics.src}
        data-site={analytics.site}
        data-exclude={UNTRACKED}
        // On the tag too, so the first page view has it.
        data-distinct-id={person ?? undefined}
        strategy="afterInteractive"
      />
    </AnalyticsPerson>
  );
}
