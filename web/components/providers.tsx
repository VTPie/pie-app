"use client";

import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import type { Session } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { invalidateMoney } from "@/lib/queries";
import { getSupabase } from "@/lib/supabase";

// ---------- Đăng nhập ----------
interface AuthState {
  session: Session | null;
  loading: boolean;
}

const AuthContext = createContext<AuthState>({ session: null, loading: true });

export function useAuth() {
  return useContext(AuthContext);
}

function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ session: null, loading: true });
  const qc = useQueryClient();

  useEffect(() => {
    const supabase = getSupabase();
    supabase.auth.getSession().then(({ data }) => {
      setState({ session: data.session, loading: false });
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      setState({ session, loading: false });
      if (event === "SIGNED_OUT") qc.clear();
    });
    return () => sub.subscription.unsubscribe();
  }, [qc]);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

// ---------- Realtime ----------
const SYNCED_TABLES = ["wallets", "expenses", "incomes", "transfers"] as const;

/**
 * Lắng nghe thay đổi từ thiết bị hoặc tab khác và làm mới dữ liệu ngay,
 * không cần reload trang.
 */
function RealtimeSync() {
  const { session } = useAuth();
  const qc = useQueryClient();
  const userId = session?.user.id;

  useEffect(() => {
    if (!userId) return;
    const supabase = getSupabase();
    let channel = supabase.channel(`user-${userId}`);
    for (const table of SYNCED_TABLES) {
      channel = channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table, filter: `user_id=eq.${userId}` },
        () => invalidateMoney(qc),
      );
    }
    channel.subscribe((status) => {
      // Kết nối lại sau khi mất mạng: kéo lại dữ liệu để bù phần bị lỡ
      if (status === "SUBSCRIBED") invalidateMoney(qc);
    });
    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, qc]);

  return null;
}

// ---------- Gốc ----------
export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 30_000, refetchOnWindowFocus: true, retry: 1 },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RealtimeSync />
        {children}
      </AuthProvider>
    </QueryClientProvider>
  );
}
