"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "@/components/providers";
import { Button, ErrorText } from "@/components/ui";
import { getSupabase } from "@/lib/supabase";

export default function LoginPage() {
  const { session } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (session) router.replace("/");
  }, [session, router]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    // Ứng dụng chỉ có một tài khoản, tạo sẵn trên Supabase: không có đăng ký.
    const { error } = await getSupabase().auth.signInWithPassword({
      email,
      password,
    });
    setBusy(false);
    if (error) setError(translateError(error.message));
  }

  const inputClass =
    "h-12 rounded-xl border border-border bg-surface px-4 font-normal outline-none focus:border-primary";

  return (
    <div className="pt-safe mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6">
      <div className="mb-8 flex flex-col items-center gap-3 text-center">
        <Image
          src="/logo.png"
          alt=""
          width={112}
          height={112}
          priority
          className="h-28 w-28 mix-blend-multiply dark:invert dark:mix-blend-screen"
        />
        <h1 className="text-2xl font-bold">Pie</h1>
        <p className="text-sm text-muted">Thống kê chi tiêu cá nhân</p>
      </div>

      <form onSubmit={submit} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-sm font-medium">
          Email
          <input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Mật khẩu
          <input
            type="password"
            autoComplete="current-password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClass}
          />
        </label>

        <ErrorText error={error} />

        <Button type="submit" loading={busy} className="mt-2 h-12">
          Đăng nhập
        </Button>
      </form>
    </div>
  );
}

function translateError(message: string): string {
  if (/invalid login credentials/i.test(message))
    return "Email hoặc mật khẩu không đúng.";
  if (/password should be at least/i.test(message))
    return "Mật khẩu cần ít nhất 6 ký tự.";
  if (/failed to fetch|network/i.test(message))
    return "Không kết nối được máy chủ.";
  return message;
}
