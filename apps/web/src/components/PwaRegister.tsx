"use client";

import { useEffect } from "react";

export function PwaRegister() {
  useEffect(() => {
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      if (process.env.NODE_ENV !== "production") {
        // Unregister any stale service workers in local development so CSS/JS updates immediately
        navigator.serviceWorker.getRegistrations().then((registrations) => {
          registrations.forEach((registration) => {
            void registration.unregister();
          });
        });
        if ("caches" in window) {
          caches.keys().then((keys) => {
            keys.forEach((key) => {
              void caches.delete(key);
            });
          });
        }
        return;
      }

      window.addEventListener("load", () => {
        navigator.serviceWorker
          .register("/sw.js")
          .then((registration) => {
            // Check for service worker updates
            registration.onupdatefound = () => {
              const installingWorker = registration.installing;
              if (installingWorker) {
                installingWorker.onstatechange = () => {
                  if (
                    installingWorker.state === "installed" &&
                    navigator.serviceWorker.controller
                  ) {
                    // New content is available; notify or gracefully refresh
                    console.info("[PWA] New version installed and ready on next reload.");
                  }
                };
              }
            };
          })
          .catch((err) => {
            // Silent fallback: offline persistence in IndexedDB still functions
            console.warn("[PWA] Service worker registration error:", err);
          });
      });
    }
  }, []);

  return null;
}
