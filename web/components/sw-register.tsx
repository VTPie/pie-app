"use client";

import { useEffect } from "react";

/**
 * Đăng ký service worker (chỉ ở bản production: ở chế độ dev, cache dễ giữ code cũ).
 * Service worker chỉ chạy trên HTTPS hoặc localhost.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .catch((err) => console.warn("Không đăng ký được service worker:", err));
  }, []);
  return null;
}
