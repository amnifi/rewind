// Rewind service worker: offline fallback page, build-file caching and push
// notifications. Registered as /sw.js?v=<build> by ServiceWorker in
// src/components/pwa; the version names the cache, so each deploy starts a
// fresh one and drops the last.

const VERSION = new URL(self.location.href).searchParams.get("v") || "dev";
const CACHE = `rewind-${VERSION}`;
const OFFLINE_URL = "/~offline";
// Dev chunks keep their names while their contents change: never cache them.
const CACHING = VERSION !== "dev";

/**
 * Only build output and the app icons are the same for every visitor.
 * Pages, RSC payloads, API responses and attachments can hold one account's
 * data, so they are never cached: a cache isn't tied to a session and would
 * outlive sign-out, expiry or a switch of account on a shared device.
 */
// Bump when the icon files change, with the ?v= in src/app/manifest.json and
// the favicon in src/app/layout.tsx: a new URL makes installed apps, the HTTP
// cache and this worker fetch the new icons. The apple-touch-icon keeps a
// bare URL (iOS reads it once, at install).
const ICON_VERSION = "2";
const ICONS = [
  `/icons/icon-192.png?v=${ICON_VERSION}`,
  `/icons/icon-512.png?v=${ICON_VERSION}`,
  `/icons/icon-maskable-512.png?v=${ICON_VERSION}`,
  "/apple-touch-icon.png",
  `/favicon.ico?v=${ICON_VERSION}`,
];
const ICON_PATHS = ICONS.map((url) => url.split("?")[0]);

function isShared(pathname) {
  return pathname.startsWith("/_next/static/") || ICON_PATHS.includes(pathname);
}

/**
 * Caches the offline page with the scripts, stylesheets and preloaded fonts
 * it references. Matches inside the inline RSC payload stop at its escaped
 * quotes.
 */
async function precache() {
  const cache = await caches.open(CACHE);
  const page = await fetch(OFFLINE_URL, { cache: "reload" });
  if (!page.ok) throw new Error(`${OFFLINE_URL} returned ${page.status}`);
  const html = await page.clone().text();
  const files = new Set(html.match(/\/_next\/static\/[^"'\\\s)]+/g));
  await cache.addAll([...files, ...ICONS]);
  await cache.put(OFFLINE_URL, page);
}

self.addEventListener("install", (event) => {
  event.waitUntil(CACHING ? precache() : Promise.resolve());
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // Drops the previous build's cache, and any left by the old Serwist worker.
      for (const key of await caches.keys()) {
        if (key !== CACHE) await caches.delete(key);
      }
      if (self.registration.navigationPreload) {
        await (CACHING
          ? self.registration.navigationPreload.enable()
          : self.registration.navigationPreload.disable());
      }
      await self.clients.claim();
    })(),
  );
});

async function navigate(event) {
  try {
    return (await event.preloadResponse) || (await fetch(event.request));
  } catch {
    return (await caches.match(OFFLINE_URL)) || Response.error();
  }
}

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) {
    const cache = await caches.open(CACHE);
    await cache.put(request, response.clone());
  }
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (!CACHING || request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    event.respondWith(navigate(event));
  } else if (isShared(url.pathname)) {
    event.respondWith(cacheFirst(request));
  }
});

// Payload sent by src/lib/push.ts: { title, body, url, tag, reminderId }.
self.addEventListener("push", (event) => {
  const data = event.data?.json() ?? {};
  event.waitUntil(
    self.registration.showNotification(data.title || "Rewind", {
      body: data.body,
      icon: `/icons/icon-192.png?v=${ICON_VERSION}`,
      // One notification per item: a repeat replaces it instead of stacking.
      tag: data.tag,
      renotify: data.tag === "cycle-check-in",
      data: { url: data.url || "/app", reminderId: data.reminderId },
      // A reminder stays until it's dealt with. Browsers without action
      // buttons (iOS) just open the app on a tap.
      requireInteraction: Boolean(data.reminderId),
      actions: data.reminderId
        ? [
            { action: "done", title: "Done" },
            { action: "snooze", title: "Snooze 1 hour" },
          ]
        : [],
    }),
  );
});

async function openApp(url) {
  const windows = await self.clients.matchAll({
    type: "window",
    includeUncontrolled: true,
  });
  const open = windows.find(
    (client) => new URL(client.url).origin === url.origin,
  );
  if (!open) return self.clients.openWindow(url.href);
  // A client-side navigation keeps any unsaved edits in that tab alive;
  // client.navigate() would reload it.
  await open.focus();
  open.postMessage({ type: "navigate", url: url.pathname + url.search });
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const { url: path, reminderId } = event.notification.data ?? {};
  const url = new URL(path || "/app", self.location.origin);
  if (reminderId && (event.action === "done" || event.action === "snooze")) {
    event.waitUntil(
      (async () => {
        const response = await fetch(
          `/api/reminders/${encodeURIComponent(reminderId)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: event.action }),
          },
        ).catch(() => null);
        // Signed out or offline: open its snooze sheet so it can be done
        // there.
        if (!response?.ok) await openApp(url);
      })(),
    );
    return;
  }
  event.waitUntil(openApp(url));
});
