import { SettingsNav } from "@/components/settings/settings-nav";

/** One Settings area: General (the hub), Account, Cycle, AI, Team and Backup. From
 * `md` up a segmented control sits above the page; on phones the hub lists the
 * pages and the others open with a back button. Each page brings its own
 * large title. Admin has its own area at `/app/admin`. */
export default function SettingsLayout({ children }: LayoutProps<"/app">) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 pt-4 sm:px-6 md:gap-6 md:pt-8 lg:px-8">
      <SettingsNav />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
