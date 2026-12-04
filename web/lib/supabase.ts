import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

type Tables = Database["public"]["Tables"];
export type Expense = Tables["expenses"]["Row"];
export type Income = Tables["incomes"]["Row"];
export type Transfer = Tables["transfers"]["Row"];
export type WalletKind = "spending" | "saving";

export interface WalletBalance {
  id: string;
  kind: WalletKind;
  name: string;
  balance: number;
}

let client: SupabaseClient<Database> | null = null;

/** Biến môi trường bắt buộc. Thiếu thì báo lỗi ngay thay vì đoán một địa chỉ mặc định. */
function requireEnv(name: string, value: string | undefined): string {
  if (!value)
    throw new Error(
      `Thiếu ${name}. Local: đặt trong web/.env.local. Vercel: Project Settings → Environment Variables, rồi deploy lại.`,
    );
  return value;
}

/**
 * URL của Supabase, lấy từ NEXT_PUBLIC_SUPABASE_URL.
 *
 * Chỉ khi chạy `next dev`: nếu URL trỏ về 127.0.0.1/localhost nhưng trang được mở qua IP LAN
 * (test trên iPhone: http://192.168.1.10:3000), đổi sang cùng hostname để điện thoại gọi được
 * Supabase đang chạy trên Mac. Next thay process.env.NODE_ENV lúc build, nên bản production
 * không chứa đoạn này.
 */
function resolveSupabaseUrl(): string {
  // Phải viết đầy đủ process.env.NEXT_PUBLIC_… để Next gắn giá trị vào code lúc build.
  const url = new URL(
    requireEnv(
      "NEXT_PUBLIC_SUPABASE_URL",
      process.env.NEXT_PUBLIC_SUPABASE_URL,
    ),
  );
  if (process.env.NODE_ENV === "development" && typeof window !== "undefined") {
    const isLoopback =
      url.hostname === "127.0.0.1" || url.hostname === "localhost";
    const pageHost = window.location.hostname;
    if (isLoopback && pageHost !== "localhost" && pageHost !== "127.0.0.1") {
      url.hostname = pageHost;
    }
  }
  return url.origin;
}

/** Supabase client dùng trong trình duyệt (phiên đăng nhập lưu ở localStorage). */
export function getSupabase(): SupabaseClient<Database> {
  if (client) return client;
  const key = requireEnv(
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
  client = createClient<Database>(resolveSupabaseUrl(), key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      // Chỉ đăng nhập bằng mật khẩu: không có link email (xác nhận, magic link, quên mật khẩu)
      // hay OAuth, nên không đọc token từ URL. Nhờ vậy một link chứa token lạ không thể
      // đăng nhập máy này vào phiên khác. Nếu sau này thêm luồng qua email/OAuth thì bật lại.
      detectSessionInUrl: false,
    },
  });
  return client;
}
