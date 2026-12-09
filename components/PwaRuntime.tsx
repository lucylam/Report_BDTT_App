"use client";

import { useEffect } from "react";

export const PwaRuntime = (): null => {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV !== "production" || window.location.protocol !== "https:") {
      // Khi chạy dev (localhost) không dùng service worker: gỡ bản cũ để nó không chặn lưu lượng dev.
      void navigator.serviceWorker
        .getRegistrations()
        .then((registrations) => Promise.all(registrations.map((item) => item.unregister())))
        .catch(() => undefined);
      return;
    }

    const registerServiceWorker = async (): Promise<void> => {
      try {
        await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      } catch (error) {
        console.error("[PwaRuntime]", error);
      }
    };

    void registerServiceWorker();
  }, []);

  return null;
};

