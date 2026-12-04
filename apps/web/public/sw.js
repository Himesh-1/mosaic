// Mosaic PWA Service Worker (Phase 2 - Offline Foundation)
const CACHE_VERSION = "mosaic-cache-v2";
const STATIC_CACHE = `mosaic-static-${CACHE_VERSION}`;
const SHELL_CACHE = `mosaic-shell-${CACHE_VERSION}`;

// Precache essential application assets
const PRECACHE_ASSETS = [
  "/",
  "/manifest.json",
  "/favicon.ico"
];

// 1. Install event: precache shell assets
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => {
      return cache.addAll(PRECACHE_ASSETS).catch((err) => {
        console.warn("[SW] Precache asset caching warning:", err);
      });
    }).then(() => self.skipWaiting())
  );
});

// 2. Activate event: purge outdated caches
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== STATIC_CACHE && cacheName !== SHELL_CACHE) {
            return caches.delete(cacheName);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// 3. Fetch event: apply precise caching policies
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // A. Never cache mutating requests or non-GET requests
  if (request.method !== "GET") {
    return;
  }

  // B. Never cache API requests, auth routes, or WebSocket signaling in SW
  // (Durable offline synchronization is handled by the application outbox and IndexedDB)
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/ws/")) {
    return;
  }

  // C. Versioned static assets (/_next/static/): Cache-first
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.open(STATIC_CACHE).then((cache) => {
        return cache.match(request).then((cachedResponse) => {
          if (cachedResponse) {
            return cachedResponse;
          }
          return fetch(request).then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              cache.put(request, networkResponse.clone());
            }
            return networkResponse;
          });
        });
      })
    );
    return;
  }

  // D. Google Fonts or external CDN assets: Stale-While-Revalidate
  if (url.origin.includes("fonts.googleapis.com") || url.origin.includes("fonts.gstatic.com")) {
    event.respondWith(
      caches.open(STATIC_CACHE).then((cache) => {
        return cache.match(request).then((cachedResponse) => {
          const fetchPromise = fetch(request).then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              cache.put(request, networkResponse.clone());
            }
            return networkResponse;
          }).catch(() => null);
          return cachedResponse || fetchPromise;
        });
      })
    );
    return;
  }

  // E. HTML Navigation requests: Stale-while-revalidate with offline fallback
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const responseClone = networkResponse.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(request, responseClone));
          }
          return networkResponse;
        })
        .catch(async () => {
          // Offline fallback: try matching requested page, or return cached root shell
          const cached = await caches.match(request);
          if (cached) return cached;
          const shell = await caches.match("/");
          if (shell) return shell;
          return new Response(
            `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Mosaic Offline</title><style>body{font-family:sans-serif;background:#FAF8FF;color:#131B2E;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;padding:20px;text-align:center;}</style></head><body><div><h2>You are currently offline</h2><p>Your local space data is saved. Connect to the internet to sync updates.</p></div></body></html>`,
            { headers: { "Content-Type": "text/html" } }
          );
        })
    );
    return;
  }
});

// 4. Push event: display native browser notification
self.addEventListener("push", (event) => {
  let data = { title: "Mosaic", body: "New activity in your Space", url: "/" };
  if (event.data) {
    try {
      data = event.data.json();
    } catch {
      data = { title: "Mosaic", body: event.data.text(), url: "/" };
    }
  }

  const options = {
    body: data.body,
    icon: "/favicon.ico",
    badge: "/favicon.ico",
    data: { url: data.url || "/" },
    vibrate: [100, 50, 100],
  };

  event.waitUntil(self.registration.showNotification(data.title || "Mosaic", options));
});

// 5. Notification click event: focus or open the target Space
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || "/";

  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.includes(targetUrl) && "focus" in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});
