"use client";

import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import type { ExpenseCategory, IncomeSource } from "./catalog";
import { monthKey, newId, type Month } from "./format";
import {
  getSupabase,
  type Expense,
  type Income,
  type Transfer,
  type WalletBalance,
} from "./supabase";

// Mọi truy cập dữ liệu đi qua file này (Repository). Giao diện không gọi Supabase trực tiếp.

export const keys = {
  wallets: ["wallets"] as const,
  expenses: (period: string) => ["expenses", period] as const,
  history: (from: string, to: string) => ["history", from, to] as const,
  walletHistory: (walletId: string) => ["history", "wallet", walletId] as const,
};

function unwrap<T>(res: {
  data: T | null;
  error: { message: string } | null;
}): T {
  if (res.error) throw new Error(translateDbError(res.error.message));
  return res.data as T;
}

function translateDbError(message: string): string {
  if (/expenses_khac_needs_detail/.test(message))
    return "Chọn “Phát sinh” thì cần nhập chi tiết chi tiêu.";
  if (/incomes_source_wallet_rule/.test(message))
    return "Lương và Cashback chỉ vào Ví chi tiêu, Freelance chỉ vào Ví tiết kiệm.";
  if (/transfers_different_wallets/.test(message))
    return "Ví chuyển và ví nhận phải khác nhau.";
  if (/row-level security/i.test(message))
    return "Không có quyền thực hiện thao tác này.";
  if (/failed to fetch|network/i.test(message))
    return "Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.";
  return message;
}

/** Làm mới mọi dữ liệu liên quan đến tiền (số dư, chi tiêu, lịch sử). */
export function invalidateMoney(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: keys.wallets });
  qc.invalidateQueries({ queryKey: ["expenses"] });
  qc.invalidateQueries({ queryKey: ["history"] });
}

// ---------- Ví ----------

export function useWallets() {
  return useQuery({
    queryKey: keys.wallets,
    queryFn: async () => {
      const rows = unwrap(
        await getSupabase().from("wallet_balances").select("*"),
      );
      return rows
        .map((r) => ({
          id: r.id!,
          kind: r.kind as WalletBalance["kind"],
          name: r.name!,
          balance: r.balance ?? 0,
        }))
        .sort(
          (a, b) =>
            (a.kind === "spending" ? -1 : 1) - (b.kind === "spending" ? -1 : 1),
        );
    },
  });
}

// ---------- Chi tiêu ----------

/** Chi tiêu tính vào kỳ m (theo period_month, không theo ngày chi: có khoản trả sau). */
export function useExpenses(m: Month) {
  const period = monthKey(m);
  return useQuery({
    queryKey: keys.expenses(period),
    queryFn: async () =>
      unwrap(
        await getSupabase()
          .from("expenses")
          .select("*")
          .is("deleted_at", null)
          .eq("period_month", period)
          .order("spent_at", { ascending: false }),
      ) as Expense[],
  });
}

export interface ExpenseInput {
  category: ExpenseCategory;
  detail: string;
  amount: number;
  /** Kỳ tính chi tiêu (kỳ của ngày chi, hoặc kỳ sau nếu trả sau). */
  period: Month;
}

export function useAddExpense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: ExpenseInput & { walletId: string }) => {
      unwrap(
        await getSupabase()
          .from("expenses")
          .insert({
            id: newId(),
            wallet_id: input.walletId,
            category: input.category,
            detail: input.category === "khac" ? input.detail.trim() : "",
            amount: input.amount,
            // Theo spec: ngày chi là ngày hiện tại
            spent_at: new Date().toISOString(),
            period_month: monthKey(input.period),
          }),
      );
    },
    onSettled: () => invalidateMoney(qc),
  });
}

export function useUpdateExpense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (
      input: ExpenseInput & { id: string; spentAt: string },
    ) => {
      unwrap(
        await getSupabase()
          .from("expenses")
          .update({
            category: input.category,
            detail: input.category === "khac" ? input.detail.trim() : "",
            amount: input.amount,
            spent_at: input.spentAt,
            period_month: monthKey(input.period),
          })
          .eq("id", input.id),
      );
    },
    onSettled: () => invalidateMoney(qc),
  });
}

export function useDeleteExpense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => softDelete("expenses", id),
    onSettled: () => invalidateMoney(qc),
  });
}

// ---------- Thu nhập & chuyển ví ----------

export type HistoryItem =
  | ({ type: "income"; at: string } & Income)
  | ({ type: "transfer"; at: string } & Transfer);

export function useWalletHistory(from: Date, to: Date) {
  const f = from.toISOString();
  const t = to.toISOString();
  return useQuery({
    queryKey: keys.history(f, t),
    queryFn: async (): Promise<HistoryItem[]> => {
      const db = getSupabase();
      const [incomes, transfers] = await Promise.all([
        db
          .from("incomes")
          .select("*")
          .is("deleted_at", null)
          .gte("received_at", f)
          .lt("received_at", t),
        db
          .from("transfers")
          .select("*")
          .is("deleted_at", null)
          .gte("transferred_at", f)
          .lt("transferred_at", t),
      ]);
      const items: HistoryItem[] = [
        ...unwrap(incomes).map((i) => ({
          ...i,
          type: "income" as const,
          at: i.received_at,
        })),
        ...unwrap(transfers).map((x) => ({
          ...x,
          type: "transfer" as const,
          at: x.transferred_at,
        })),
      ];
      return items.sort((a, b) => b.at.localeCompare(a.at));
    },
  });
}

/** Một giao dịch của ví, kèm số tiền vào (+) / ra (−) và số dư ngay sau giao dịch. */
export type WalletHistoryEntry = HistoryItem & {
  delta: number;
  balanceAfter: number;
};

/**
 * Toàn bộ lịch sử của một ví (không giới hạn kỳ): thu nhập vào ví, chuyển đến, chuyển đi.
 * Dùng cho Ví tiết kiệm, nơi không có chi tiêu trực tiếp. Mới nhất lên đầu.
 */
export function useWalletFullHistory(walletId: string | undefined) {
  return useQuery({
    queryKey: keys.walletHistory(walletId ?? ""),
    enabled: !!walletId,
    queryFn: async (): Promise<WalletHistoryEntry[]> => {
      const db = getSupabase();
      const id = walletId!;
      const [incomes, transfers] = await Promise.all([
        db
          .from("incomes")
          .select("*")
          .is("deleted_at", null)
          .eq("wallet_id", id),
        db
          .from("transfers")
          .select("*")
          .is("deleted_at", null)
          .or(`from_wallet_id.eq.${id},to_wallet_id.eq.${id}`),
      ]);
      const items: HistoryItem[] = [
        ...unwrap(incomes).map((i) => ({
          ...i,
          type: "income" as const,
          at: i.received_at,
        })),
        ...unwrap(transfers).map((x) => ({
          ...x,
          type: "transfer" as const,
          at: x.transferred_at,
        })),
      ];
      // Cộng dồn từ cũ đến mới để có số dư sau từng giao dịch.
      items.sort(
        (a, b) =>
          a.at.localeCompare(b.at) || a.created_at.localeCompare(b.created_at),
      );
      let balance = 0;
      const entries = items.map((item) => {
        const delta =
          item.type === "income" || item.to_wallet_id === id
            ? item.amount
            : -item.amount;
        balance += delta;
        return { ...item, delta, balanceAfter: balance };
      });
      return entries.reverse();
    },
  });
}

export interface IncomeInput {
  walletId: string;
  source: IncomeSource;
  note: string;
  amount: number;
  /** ISO; mặc định là lúc bấm lưu. */
  receivedAt?: string;
}

export function useAddIncome() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: IncomeInput) => {
      unwrap(
        await getSupabase()
          .from("incomes")
          .insert({
            id: newId(),
            wallet_id: input.walletId,
            source: input.source,
            note: input.note.trim(),
            amount: input.amount,
            received_at: input.receivedAt ?? new Date().toISOString(),
          }),
      );
    },
    onSettled: () => invalidateMoney(qc),
  });
}

export function useUpdateIncome() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: IncomeInput & { id: string }) => {
      unwrap(
        await getSupabase()
          .from("incomes")
          .update({
            wallet_id: input.walletId,
            source: input.source,
            note: input.note.trim(),
            amount: input.amount,
            ...(input.receivedAt ? { received_at: input.receivedAt } : {}),
          })
          .eq("id", input.id),
      );
    },
    onSettled: () => invalidateMoney(qc),
  });
}

export interface TransferInput {
  fromWalletId: string;
  toWalletId: string;
  amount: number;
  note: string;
}

export function useAddTransfer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: TransferInput) => {
      unwrap(
        await getSupabase().from("transfers").insert({
          id: newId(),
          from_wallet_id: input.fromWalletId,
          to_wallet_id: input.toWalletId,
          amount: input.amount,
          note: input.note.trim(),
          transferred_at: new Date().toISOString(),
        }),
      );
    },
    onSettled: () => invalidateMoney(qc),
  });
}

export function useUpdateTransfer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (
      input: TransferInput & { id: string; transferredAt: string },
    ) => {
      unwrap(
        await getSupabase()
          .from("transfers")
          .update({
            from_wallet_id: input.fromWalletId,
            to_wallet_id: input.toWalletId,
            amount: input.amount,
            note: input.note.trim(),
            transferred_at: input.transferredAt,
          })
          .eq("id", input.id),
      );
    },
    onSettled: () => invalidateMoney(qc),
  });
}

export function useDeleteHistoryItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (item: { type: "income" | "transfer"; id: string }) =>
      softDelete(item.type === "income" ? "incomes" : "transfers", item.id),
    onSettled: () => invalidateMoney(qc),
  });
}

// ---------- Chung ----------

async function softDelete(
  table: "expenses" | "incomes" | "transfers",
  id: string,
) {
  unwrap(
    await getSupabase()
      .from(table)
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", id),
  );
}
