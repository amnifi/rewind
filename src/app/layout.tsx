import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Geist, Geist_Mono } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import { PauseOffscreenLoops } from "@/components/app/pause-offscreen-loops";
import { ServiceWorker } from "@/components/pwa/service-worker";
import { Toaster } from "@/components/ui/toast";
import { TooltipProvider } from "@/components/ui/tooltip";
import { sidebarWidthScript } from "@/lib/sidebar-width";
import { THEME_COLORS, themeScript } from "@/lib/theme";
import { cn } from "@/lib/utils";

const geist = Geist({
  variable: "--font-geist",
  subsets: ["latin"],
});

/** Numbers only: times, dates, counts and badges (see `num` in globals.css). */
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// The Amnifi wordmark face, for the logo lockup only.
const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "Rewind", template: "%s · Rewind" },
  description: "A calm place for your reminders.",
  applicationName: "Rewind",
  // iOS ignores theme-color for the status bar; "black-translucent" lets the
  // page draw under it, so the sticky header paints it in the active theme.
  appleWebApp: {
    capable: true,
    title: "Rewind",
    statusBarStyle: "black-translucent",
  },
  // Use a static PNG at iOS's conventional discovery path, without a query.
  // Explicit icons also keep app/icon.svg out of the home screen candidates.
  // The favicon's ?v= matches ICON_VERSION in public/sw.js: bump both when
  // the icons change so browsers and installed apps refetch them.
  icons: {
    icon: "/favicon.ico?v=2",
    apple: {
      url: "/apple-touch-icon.png",
      sizes: "180x180",
      type: "image/png",
    },
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: THEME_COLORS.light },
    { media: "(prefers-color-scheme: dark)", color: THEME_COLORS.dark },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn(
        "h-full antialiased font-sans",
        geist.variable,
        geistMono.variable,
        bricolage.variable,
      )}
    >
      <head>
        {/* Applies the saved theme before first paint to avoid a flash. */}
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static inline theme script
          dangerouslySetInnerHTML={{ __html: themeScript }}
        />
        {/* Restores the dragged sidebar width before first paint. */}
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static inline sidebar width script
          dangerouslySetInnerHTML={{ __html: sidebarWidthScript }}
        />
      </head>
      <body className="flex min-h-full flex-col">
        <ServiceWorker />
        <PauseOffscreenLoops />
        <TooltipProvider>
          {children}
          <Toaster />
        </TooltipProvider>
        {/* Optional analytics, off unless the install sets a script. */}
        {process.env.NEXT_PUBLIC_ANALYTICS_SRC && (
          <Script
            src={process.env.NEXT_PUBLIC_ANALYTICS_SRC}
            data-site={process.env.NEXT_PUBLIC_ANALYTICS_SITE}
            strategy="afterInteractive"
          />
        )}
      </body>
    </html>
  );
}
