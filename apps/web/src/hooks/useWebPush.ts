"use client";

import { useState, useEffect, useCallback } from "react";

export function useWebPush() {
  const [isSupported, setIsSupported] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission>("default");

  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window && "serviceWorker" in navigator) {
      setIsSupported(true);
      setPermission(Notification.permission);
    }
  }, []);

  const requestPermission = useCallback(async (): Promise<boolean> => {
    if (!isSupported) return false;

    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result === "granted") {
        // Show test welcome notification
        if (navigator.serviceWorker.controller) {
          navigator.serviceWorker.ready.then((reg) => {
            reg.showNotification("Mosaic Notifications Active", {
              body: "You'll be alerted when someone @mentions you or shares files directly.",
              icon: "/favicon.ico",
              badge: "/favicon.ico",
            });
          });
        }
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, [isSupported]);

  return {
    isSupported,
    permission,
    isSubscribed: permission === "granted",
    requestPermission,
  };
}
