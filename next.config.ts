import { readFileSync } from "node:fs";
import type { NextConfig } from "next";
import {
  PHASE_PRODUCTION_BUILD,
  PHASE_PRODUCTION_SERVER,
} from "next/constants";

export default function config(phase: string): NextConfig {
  // next start evaluates this file again. Use the ID written by next build
  // so every replica, client and service worker agrees on the same deployment.
  const deploymentId =
    process.env.NEXT_DEPLOYMENT_ID ||
    (phase === PHASE_PRODUCTION_BUILD
      ? crypto.randomUUID()
      : phase === PHASE_PRODUCTION_SERVER
        ? readFileSync(".next/BUILD_ID", "utf8").trim()
        : undefined);
  return {
    ...(deploymentId && { deploymentId, generateBuildId: () => deploymentId }),
    // Bottom-left would cover the sidebar's user menu.
    devIndicators: { position: "bottom-right" },
    cacheComponents: true,
    partialPrefetching: true,
    reactCompiler: true,
    // Loaded from node_modules at runtime: BullMQ ships Lua scripts it reads
    // from disk, and Bull Board finds its UI files with a hidden require.
    serverExternalPackages: [
      "bullmq",
      "ioredis",
      "@bull-board/api",
      "@bull-board/hono",
      "@bull-board/ui",
    ],
    env: {
      // Names the service worker's caches. A new value per build makes the
      // browser install the worker again, which drops the previous build's
      // files. "dev" turns caching off, since dev chunks change in place.
      NEXT_PUBLIC_SW_VERSION: deploymentId ?? "dev",
    },
    experimental: {
      agentUpgrade: "security",
      // Not `useOffline`: it replays a Server Action whose fetch rejected,
      // but the action may already have run (the response is what got lost),
      // so creates would duplicate and toggles flip back.
      // The repo lives on a FUSE (NTFS) mount where file-change events don't
      // arrive: skip the persistent dev cache, which would otherwise restore
      // stale output on restart.
      ...(process.env.NEXT_POLL && { turbopackFileSystemCacheForDev: false }),
    },
    // Poll instead of waiting for file-change events (see above).
    ...(process.env.NEXT_POLL && {
      watchOptions: { pollIntervalMs: 1000 },
    }),
    turbopack: {
      rules: {
        "*.css": {
          loaders: ["@tailwindcss/turbopack"],
          as: "*.css",
        },
      },
    },
    async redirects() {
      // Reminders used to be "Today"; keep old bookmarks and installed
      // app shortcuts working.
      return [
        {
          source: "/app/v1/today",
          destination: "/app/reminders",
          permanent: true,
        },
        // Profile, AI and team pages moved into one Settings area. Browsers
        // may hold these as permanent, so they keep pointing at a live page.
        ...[
          ["/app/v1/profile", "/app/settings/account"],
          ["/app/v1/ai", "/app/settings/ai"],
          ["/app/v1/organization", "/app/settings/team"],
          ["/app/profile", "/app/settings/account"],
          ["/app/ai", "/app/settings/ai"],
          ["/app/organization", "/app/settings/team"],
          // Reminders' first address, and older installed apps' Add shortcut
          // (`/app/today?add=1`; the query carries over).
          ["/app/today", "/app/reminders"],
        ].map(([source, destination]) => ({
          source,
          destination,
          permanent: true,
        })),
        // The app used to live under /app/v1; keep old bookmarks, sent links
        // (invitation emails, notifications) and installed shortcuts working.
        // Query strings carry over. Temporary, so browsers never cache it.
        { source: "/app/v1", destination: "/app", permanent: false },
        {
          source: "/app/v1/:path*",
          destination: "/app/:path*",
          permanent: false,
        },
      ];
    },
    async rewrites() {
      // Admin lives at /app/admin. Browsers may still hold an old permanent
      // /app/admin -> /app/settings/admin redirect, so the old URLs show the
      // admin pages instead of redirecting back, which would loop.
      return [
        {
          source: "/app/settings/admin/ai",
          destination: "/app/admin/ai",
        },
        { source: "/app/settings/admin", destination: "/app/admin" },
      ];
    },
    async headers() {
      return [
        {
          // Attachments (PDFs) may be framed by the app's own pages.
          source: "/((?!api/files/).*)",
          headers: [{ key: "X-Frame-Options", value: "DENY" }],
        },
        {
          source: "/api/files/:path*",
          headers: [{ key: "X-Frame-Options", value: "SAMEORIGIN" }],
        },
        {
          source: "/(.*)",
          headers: [
            {
              key: "Content-Security-Policy",
              value: "base-uri 'self'; object-src 'none'",
            },
            { key: "X-Content-Type-Options", value: "nosniff" },
            {
              // Nothing here uses these, embedded pages included.
              key: "Permissions-Policy",
              value: "camera=(), microphone=(), geolocation=()",
            },
            {
              key: "Referrer-Policy",
              value: "strict-origin-when-cross-origin",
            },
          ],
        },
        {
          // Always fetch the worker fresh so a deploy reaches open tabs.
          source: "/sw.js",
          headers: [
            {
              key: "Content-Type",
              value: "application/javascript; charset=utf-8",
            },
            {
              key: "Cache-Control",
              value: "no-cache, no-store, must-revalidate",
            },
            {
              key: "Content-Security-Policy",
              value: "default-src 'self'; script-src 'self'",
            },
          ],
        },
      ];
    },
  };
}
