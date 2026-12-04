import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";

const isDev = process.env.NODE_ENV === "development";
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

/** Biến môi trường mà web cần. Thiếu một biến thì `next build` dừng ngay (xem cuối file). */
const REQUIRED_ENV = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
] as const;

/**
 * Nơi duy nhất ngoài chính app mà trình duyệt được gọi tới: Supabase (REST, Auth, Realtime).
 * Khi chạy `next dev` với Supabase local (127.0.0.1 / localhost), cho phép mọi host ở cổng đó,
 * vì lib/supabase.ts tự đổi sang IP LAN khi mở app trên điện thoại để test.
 */
function supabaseSources(): string[] {
  if (!supabaseUrl) return [];
  const url = new URL(supabaseUrl);
  const ws = url.protocol === "https:" ? "wss:" : "ws:";
  const isLoopback =
    url.hostname === "127.0.0.1" || url.hostname === "localhost";
  const host = isDev && isLoopback ? `*:${url.port}` : url.host;
  return [`${url.protocol}//${host}`, `${ws}//${host}`];
}

const supabaseIsHttps = supabaseUrl?.startsWith("https:") ?? false;

/**
 * Content Security Policy.
 *
 * script-src cần 'unsafe-inline': trang được prerender tĩnh, và Next.js chèn script inline
 * (dữ liệu RSC) không có nonce. Muốn bỏ 'unsafe-inline' thì phải dùng nonce qua proxy.ts,
 * nghĩa là render động mọi request (xem node_modules/next/dist/docs/app/guides/content-security-policy.md).
 * Phần bảo vệ chính ở đây: connect-src chỉ cho Supabase, nên script lạ không gửi được token
 * đi nơi khác bằng fetch/WebSocket; không nhúng được script từ domain ngoài; không bị nhúng iframe.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self'",
  ["connect-src 'self'", ...supabaseSources()].join(" "),
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  // Chỉ khi chạy với Supabase HTTPS (bản deploy); local dùng http nên không bật.
  ...(supabaseIsHttps ? ["upgrade-insecure-requests"] : []),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  // Trình duyệt cũ không hiểu frame-ancestors.
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  // Trình duyệt bỏ qua HSTS trên http (localhost), nên đặt luôn cũng không ảnh hưởng local.
  // Không dùng includeSubDomains/preload để không ràng buộc các subdomain khác nếu sau này gắn domain riêng.
  { key: "Strict-Transport-Security", value: "max-age=63072000" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Service worker luôn phải lấy bản mới nhất, không cache
      {
        source: "/sw.js",
        headers: [
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
          },
          {
            key: "Content-Type",
            value: "application/javascript; charset=utf-8",
          },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default function config(phase: string): NextConfig {
  // Quên đặt biến trên Vercel thì build báo lỗi luôn, không deploy ra một bản không kết nối được.
  if (phase === PHASE_PRODUCTION_BUILD) {
    const missing = REQUIRED_ENV.filter((name) => !process.env[name]);
    if (missing.length > 0)
      throw new Error(
        `Thiếu biến môi trường: ${missing.join(", ")}. Local: đặt trong web/.env.local. Vercel: Project Settings → Environment Variables.`,
      );
  }
  return nextConfig;
}
