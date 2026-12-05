"use client";

import Image from "next/image";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  LogOut,
  MoreHorizontal,
  Pencil,
  PiggyBank,
  Plus,
  Trash2,
  Wallet,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ExpenseSheet } from "@/components/expense-form";
import { IncomeSheet } from "@/components/income-form";
import { useAuth } from "@/components/providers";
import { Marquee } from "@/components/marquee";
import { TransferSheet } from "@/components/transfer-form";
import {
  Button,
  ConfirmSheet,
  ErrorText,
  MonthFilter,
  Sheet,
  Spinner,
} from "@/components/ui";
import {
  categoryLabel,
  expenseDisplayName,
  OTHER_CATEGORY,
  incomeDisplayName,
} from "@/lib/catalog";
import {
  currentMonth,
  cycleDates,
  formatDate,
  formatMoney,
  monthKey,
  monthLabel,
  monthOf,
  monthRange,
  type Month,
} from "@/lib/format";
import {
  useDeleteExpense,
  useDeleteHistoryItem,
  useExpenses,
  useWalletFullHistory,
  useWalletHistory,
  useWallets,
  type HistoryItem,
  type WalletHistoryEntry,
} from "@/lib/queries";
import {
  getSupabase,
  type Expense,
  type Income,
  type Transfer,
  type WalletBalance,
  type WalletKind,
} from "@/lib/supabase";

type Dialog =
  | { kind: "none" }
  | { kind: "add-expense" }
  | { kind: "edit-expense"; expense: Expense }
  | { kind: "expense-actions"; expense: Expense }
  | { kind: "history-actions"; item: HistoryItem }
  | { kind: "delete-expense"; expense: Expense }
  | { kind: "income" }
  | { kind: "transfer"; from: WalletKind }
  | { kind: "delete-history"; item: HistoryItem }
  | { kind: "edit-income"; income: Income }
  | { kind: "edit-transfer"; transfer: Transfer };

export default function HomePage() {
  const { session, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !session) router.replace("/login");
  }, [loading, session, router]);

  if (loading || !session) return <Spinner />;
  return <Dashboard email={session.user.email ?? ""} />;
}

function Dashboard({ email }: { email: string }) {
  const [tab, setTab] = useState<WalletKind>("spending");
  const [month, setMonth] = useState<Month>(currentMonth);
  const { from, to } = useMemo(() => monthRange(month), [month]);
  const cycle = cycleDates(month);
  const wallets = useWallets();
  const expenses = useExpenses(month);
  const history = useWalletHistory(from, to);
  const deleteExpense = useDeleteExpense();
  const deleteHistory = useDeleteHistoryItem();
  const [dialog, setDialog] = useState<Dialog>({ kind: "none" });
  const close = () => setDialog({ kind: "none" });
  const editHistory = (item: HistoryItem) =>
    setDialog(
      item.type === "income"
        ? { kind: "edit-income", income: item }
        : { kind: "edit-transfer", transfer: item },
    );

  const walletList = wallets.data ?? [];
  const walletNames = new Map(walletList.map((w) => [w.id, w.name]));
  const spendingWallet = walletList.find((w) => w.kind === "spending");
  const savingWallet = walletList.find((w) => w.kind === "saving");
  const total = (expenses.data ?? []).reduce((s, e) => s + e.amount, 0);
  // Tab Ví chi tiêu chỉ hiện giao dịch làm thay đổi Ví chi tiêu:
  // thu nhập vào ví này, tiền chuyển đến hoặc đi khỏi ví này.
  const spendingHistory = (history.data ?? []).filter((item) =>
    item.type === "income"
      ? item.wallet_id === spendingWallet?.id
      : item.from_wallet_id === spendingWallet?.id ||
        item.to_wallet_id === spendingWallet?.id,
  );

  // Số dư Ví chi tiêu chỉ tính trong kỳ đang lọc:
  // thu nhập vào ví + tiền chuyển đến − tiền chuyển đi − chi tiêu, tất cả trong kỳ.
  const spendingPeriodBalance =
    spendingWallet && expenses.data && history.data
      ? history.data.reduce((sum, item) => {
          if (item.type === "income")
            return item.wallet_id === spendingWallet.id
              ? sum + item.amount
              : sum;
          if (item.to_wallet_id === spendingWallet.id) return sum + item.amount;
          if (item.from_wallet_id === spendingWallet.id)
            return sum - item.amount;
          return sum;
        }, 0) - total
      : null;

  return (
    <div className="mx-auto flex min-h-dvh max-w-3xl flex-col gap-5 px-4 pt-4 pb-28 md:pb-10">
      <header className="pt-safe flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Image
            src="/logo.png"
            alt=""
            width={40}
            height={40}
            priority
            className="h-10 w-10 mix-blend-multiply dark:invert dark:mix-blend-screen"
          />
          <span className="text-xl font-bold">Pie</span>
        </div>
        <button
          // Chỉ đăng xuất máy này (mặc định "global" sẽ đăng xuất cả các máy khác).
          // "local" xóa phiên trên máy trước rồi mới gọi server, nên mất mạng vẫn đăng xuất được.
          onClick={() => getSupabase().auth.signOut({ scope: "local" })}
          className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-muted hover:bg-surface-2"
          title={email}
        >
          <LogOut size={16} /> Đăng xuất
        </button>
      </header>

      {/* ---------- Ví ---------- */}
      <section aria-labelledby="wallets-title" className="flex flex-col gap-3">
        <h2 id="wallets-title" className="sr-only">
          Số tiền còn lại trong ví
        </h2>
        {wallets.isPending ? (
          <Spinner />
        ) : (
          <div
            role="tablist"
            aria-label="Chọn ví"
            className="grid grid-cols-2 gap-3"
          >
            {walletList.map((w) => (
              <WalletCard
                key={w.id}
                wallet={w}
                balance={
                  w.kind === "spending" ? spendingPeriodBalance : undefined
                }
                selected={tab === w.kind}
                onSelect={() => setTab(w.kind)}
              />
            ))}
          </div>
        )}
        <ErrorText error={wallets.error} />
        <div className="grid grid-cols-2 gap-3">
          <Button
            variant="secondary"
            className="px-2 text-sm whitespace-nowrap md:text-base"
            onClick={() => setDialog({ kind: "income" })}
            disabled={!walletList.length}
          >
            <ArrowDownLeft size={18} /> Thêm thu nhập
          </Button>
          <Button
            variant="secondary"
            className="px-2 text-sm whitespace-nowrap md:text-base"
            onClick={() => setDialog({ kind: "transfer", from: tab })}
            disabled={walletList.length < 2}
          >
            <ArrowLeftRight size={18} /> Chuyển ví
          </Button>
        </div>
      </section>

      {tab === "saving" ? (
        <SavingHistory
          wallet={savingWallet}
          walletNames={walletNames}
          onEdit={editHistory}
          onMore={(item) => setDialog({ kind: "history-actions", item })}
          onDelete={(item) => setDialog({ kind: "delete-history", item })}
        />
      ) : (
        <>
          {/* ---------- Chi tiêu ---------- */}
          <section className="flex flex-col gap-3 overflow-hidden rounded-2xl border border-border bg-surface">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4">
              <h2 className="text-lg font-semibold">Chi tiêu</h2>
              <MonthFilter value={month} onChange={setMonth} />
            </div>

            <div className="flex items-end justify-between gap-3 px-4">
              <div>
                <p className="text-sm text-muted">
                  Tổng chi {monthLabel(month).toLowerCase()}{" "}
                  <span className="whitespace-nowrap">
                    (tính từ {cycle.first} đến {cycle.last})
                  </span>
                </p>
                <p className="tabular mt-[5px] text-2xl font-bold whitespace-nowrap">
                  {formatMoney(total)}
                </p>
              </div>
              <div className="hidden md:block">
                <Button
                  onClick={() => setDialog({ kind: "add-expense" })}
                  disabled={!spendingWallet}
                >
                  <Plus size={18} /> Thêm chi tiêu
                </Button>
              </div>
            </div>

            <ErrorText error={expenses.error} />
            {expenses.isPending ? (
              <Spinner />
            ) : (expenses.data ?? []).length === 0 ? (
              <p className="px-4 pt-6 pb-8 text-center text-sm text-muted">
                Chưa có chi tiêu nào trong tháng này.
              </p>
            ) : (
              <table className="w-full table-fixed text-sm">
                <thead>
                  <tr className="border-y border-border bg-surface-2 text-left text-xs font-semibold text-muted uppercase">
                    <th className="py-2 pl-4 whitespace-nowrap">
                      Loại chi tiêu
                    </th>
                    <th className="w-[4.5rem] py-2 pl-3 whitespace-nowrap md:w-32">
                      Ngày chi
                    </th>
                    <th className="w-[6.5rem] py-2 text-right md:w-36">
                      Số tiền
                    </th>
                    <th className="w-11 py-2 pr-1 md:w-24">
                      <span className="sr-only">Thao tác</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(expenses.data ?? []).map((e) => (
                    <tr key={e.id} className="hover:bg-surface-2/60">
                      <td className="py-3 pl-4">
                        <Marquee
                          text={expenseDisplayName(e)}
                          className="font-medium"
                        />
                        {(e.category === OTHER_CATEGORY || isDeferred(e)) && (
                          <p className="flex flex-wrap gap-x-1.5 text-xs text-muted">
                            {e.category === OTHER_CATEGORY && (
                              <span>{categoryLabel(OTHER_CATEGORY)}</span>
                            )}
                            {isDeferred(e) && (
                              <span className="font-medium text-amber-600 dark:text-amber-400">
                                Trả sau
                              </span>
                            )}
                          </p>
                        )}
                      </td>
                      <td className="tabular py-3 pl-3 text-muted">
                        {/* Điện thoại: dd/MM (tháng đã có ở bộ lọc). Máy tính: đủ dd/MM/yyyy */}
                        <span className="md:hidden">
                          {formatDate(e.spent_at).slice(0, 5)}
                        </span>
                        <span className="hidden md:inline">
                          {formatDate(e.spent_at)}
                        </span>
                      </td>
                      <td className="tabular py-3 text-right font-semibold">
                        {formatMoney(e.amount)}
                      </td>
                      <td className="py-3 pr-1 text-right">
                        {/* Điện thoại: 1 nút mở menu. Máy tính: hiện sẵn nút sửa và xóa */}
                        <button
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-surface-2 md:hidden"
                          onClick={() =>
                            setDialog({ kind: "expense-actions", expense: e })
                          }
                          aria-label={`Thao tác với ${expenseDisplayName(e)}`}
                        >
                          <MoreHorizontal size={18} />
                        </button>
                        <span className="hidden justify-end gap-1 md:inline-flex">
                          <IconButton
                            label="Sửa"
                            onClick={() =>
                              setDialog({ kind: "edit-expense", expense: e })
                            }
                          >
                            <Pencil size={16} />
                          </IconButton>
                          <IconButton
                            label="Xóa"
                            danger
                            onClick={() =>
                              setDialog({ kind: "delete-expense", expense: e })
                            }
                          >
                            <Trash2 size={16} />
                          </IconButton>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <div className="pb-1" />
          </section>

          {/* ---------- Thu nhập & chuyển ví ---------- */}
          <section className="flex flex-col gap-3 rounded-2xl border border-border bg-surface px-4 pt-4 pb-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">Thu nhập & chuyển ví</h2>
              <span className="text-sm text-muted">{monthLabel(month)}</span>
            </div>
            <ErrorText error={history.error} />
            {history.isPending ? (
              <Spinner />
            ) : spendingHistory.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted">
                Chưa có thu nhập hay chuyển ví trong tháng này.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {spendingHistory.map((item) => (
                  <HistoryRow
                    key={`${item.type}-${item.id}`}
                    item={item}
                    spendingWalletId={spendingWallet?.id}
                    walletNames={walletNames}
                    onEdit={() => editHistory(item)}
                    onMore={() => setDialog({ kind: "history-actions", item })}
                    onDelete={() => setDialog({ kind: "delete-history", item })}
                  />
                ))}
              </ul>
            )}
          </section>

          {/* Nút thêm chi tiêu nổi (điện thoại) */}
          <button
            onClick={() => setDialog({ kind: "add-expense" })}
            disabled={!spendingWallet}
            className="fixed right-5 bottom-[calc(1.5rem+env(safe-area-inset-bottom))] z-40 flex h-14 items-center gap-2 rounded-full bg-primary px-5 font-semibold text-primary-fg shadow-lg shadow-primary/30 active:scale-95 disabled:opacity-50 md:hidden"
          >
            <Plus size={22} /> Thêm chi tiêu
          </button>
        </>
      )}

      {/* ---------- Hộp thoại ---------- */}
      <ExpenseSheet
        open={dialog.kind === "add-expense" || dialog.kind === "edit-expense"}
        editing={dialog.kind === "edit-expense" ? dialog.expense : null}
        spendingWalletId={spendingWallet?.id}
        onClose={close}
      />

      <Sheet
        open={dialog.kind === "expense-actions"}
        onClose={close}
        title={
          dialog.kind === "expense-actions"
            ? expenseDisplayName(dialog.expense)
            : ""
        }
      >
        {dialog.kind === "expense-actions" && (
          <div className="flex flex-col gap-2">
            <p className="tabular text-sm text-muted">
              {formatMoney(dialog.expense.amount)} ·{" "}
              {formatDate(dialog.expense.spent_at)}
            </p>
            <Button
              variant="secondary"
              onClick={() =>
                setDialog({ kind: "edit-expense", expense: dialog.expense })
              }
            >
              <Pencil size={18} /> Sửa chi tiêu
            </Button>
            <Button
              variant="secondary"
              className="text-danger"
              onClick={() =>
                setDialog({ kind: "delete-expense", expense: dialog.expense })
              }
            >
              <Trash2 size={18} /> Xóa chi tiêu
            </Button>
          </div>
        )}
      </Sheet>

      <Sheet
        open={dialog.kind === "history-actions"}
        onClose={close}
        title={
          dialog.kind === "history-actions"
            ? historyTitle(dialog.item, walletNames)
            : ""
        }
      >
        {dialog.kind === "history-actions" && (
          <div className="flex flex-col gap-2">
            <p className="tabular text-sm text-muted">
              {formatMoney(dialog.item.amount)} · {formatDate(dialog.item.at)}
            </p>
            <Button
              variant="secondary"
              onClick={() => editHistory(dialog.item)}
            >
              <Pencil size={18} />{" "}
              {dialog.item.type === "income"
                ? "Sửa thu nhập"
                : "Sửa lần chuyển"}
            </Button>
            <Button
              variant="secondary"
              className="text-danger"
              onClick={() =>
                setDialog({ kind: "delete-history", item: dialog.item })
              }
            >
              <Trash2 size={18} />{" "}
              {dialog.item.type === "income"
                ? "Xóa thu nhập"
                : "Xóa lần chuyển"}
            </Button>
          </div>
        )}
      </Sheet>

      <ConfirmSheet
        open={dialog.kind === "delete-expense"}
        title="Xóa chi tiêu?"
        message={
          dialog.kind === "delete-expense" && (
            <>
              Xóa{" "}
              <b className="text-fg">{expenseDisplayName(dialog.expense)}</b>{" "}
              {formatMoney(dialog.expense.amount)} ngày{" "}
              {formatDate(dialog.expense.spent_at)}. Số tiền sẽ được cộng lại
              vào Ví chi tiêu.
            </>
          )
        }
        loading={deleteExpense.isPending}
        error={deleteExpense.error}
        onClose={() => {
          deleteExpense.reset();
          close();
        }}
        onConfirm={() => {
          if (dialog.kind !== "delete-expense") return;
          deleteExpense.mutate(dialog.expense.id, { onSuccess: close });
        }}
      />

      <IncomeSheet
        open={dialog.kind === "income" || dialog.kind === "edit-income"}
        wallets={walletList}
        editing={dialog.kind === "edit-income" ? dialog.income : null}
        defaultKind={tab}
        onClose={close}
      />

      <TransferSheet
        open={dialog.kind === "transfer" || dialog.kind === "edit-transfer"}
        wallets={walletList}
        editing={dialog.kind === "edit-transfer" ? dialog.transfer : null}
        initialFrom={dialog.kind === "transfer" ? dialog.from : "spending"}
        onClose={close}
      />

      <ConfirmSheet
        open={dialog.kind === "delete-history"}
        title={
          dialog.kind === "delete-history" && dialog.item.type === "income"
            ? "Xóa thu nhập?"
            : "Xóa lần chuyển ví?"
        }
        message={
          dialog.kind === "delete-history" &&
          describeHistoryDelete(dialog.item, walletNames)
        }
        loading={deleteHistory.isPending}
        error={deleteHistory.error}
        onClose={() => {
          deleteHistory.reset();
          close();
        }}
        onConfirm={() => {
          if (dialog.kind !== "delete-history") return;
          deleteHistory.mutate(
            { type: dialog.item.type, id: dialog.item.id },
            { onSuccess: close },
          );
        }}
      />
    </div>
  );
}

/** Thẻ ví, đồng thời là tab: nhấn để xem nội dung của ví đó. */
function WalletCard({
  wallet,
  balance,
  selected,
  onSelect,
}: {
  wallet: WalletBalance;
  /** Có thì hiện số dư trong kỳ thay cho số dư tích lũy (null = đang tải). */
  /** Số dư hiển thị thay cho số dư tích lũy (Ví chi tiêu: theo kỳ đang lọc; null = đang tải). */
  balance?: number | null;
  selected: boolean;
  onSelect: () => void;
}) {
  const saving = wallet.kind === "saving";
  const Icon = saving ? PiggyBank : Wallet;
  const shown = balance === undefined ? wallet.balance : balance;
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      onClick={onSelect}
      className={`flex flex-col justify-start rounded-2xl p-4 text-left ring-offset-2 ring-offset-bg transition active:scale-[0.98] ${
        saving ? "bg-amber-500/10 text-fg" : "bg-primary text-primary-fg"
      } ${selected ? (saving ? "ring-2 ring-amber-500" : "ring-2 ring-primary") : "opacity-75 hover:opacity-100"}`}
    >
      <div className="flex items-center gap-2 text-sm font-medium opacity-90">
        <Icon size={18} aria-hidden /> {wallet.name}
      </div>
      <p
        className={`tabular mt-2 text-lg font-bold whitespace-nowrap sm:text-xl md:text-2xl ${
          shown !== null && shown < 0
            ? saving
              ? "text-danger"
              : "text-red-200"
            : ""
        }`}
      >
        {shown === null ? "…" : formatMoney(shown)}
      </p>
    </button>
  );
}

/** Tab Ví tiết kiệm: toàn bộ lịch sử tiền vào, ra kèm số dư sau mỗi giao dịch. */
function SavingHistory({
  wallet,
  walletNames,
  onEdit,
  onMore,
  onDelete,
}: {
  wallet: WalletBalance | undefined;
  walletNames: Map<string, string>;
  onEdit: (item: HistoryItem) => void;
  onMore: (item: HistoryItem) => void;
  onDelete: (item: HistoryItem) => void;
}) {
  const history = useWalletFullHistory(wallet?.id);
  const entries = history.data ?? [];
  const totalIn = entries.reduce((s, e) => s + Math.max(e.delta, 0), 0);
  const totalOut = entries.reduce((s, e) => s + Math.max(-e.delta, 0), 0);

  return (
    <section
      role="tabpanel"
      className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4"
    >
      <div>
        <h2 className="text-lg font-semibold">
          Lịch sử {wallet?.name ?? "Ví tiết kiệm"}
        </h2>
        <p className="text-sm text-muted">Tất cả giao dịch, mới nhất ở trên.</p>
      </div>

      {entries.length > 0 && (
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-xl bg-surface-2 px-3 py-2">
            <p className="text-muted">Tổng tiền vào</p>
            <p className="tabular font-semibold whitespace-nowrap text-income">
              {totalIn > 0 ? "+" : ""}
              {formatMoney(totalIn)}
            </p>
          </div>
          <div className="rounded-xl bg-surface-2 px-3 py-2">
            <p className="text-muted">Tổng tiền ra</p>
            <p className="tabular font-semibold whitespace-nowrap text-danger">
              {totalOut > 0 ? "−" : ""}
              {formatMoney(totalOut)}
            </p>
          </div>
        </div>
      )}

      <ErrorText error={history.error} />
      {history.isPending ? (
        <Spinner />
      ) : entries.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">
          Ví này chưa có giao dịch nào.
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {entries.map((entry) => (
            <SavingRow
              key={`${entry.type}-${entry.id}`}
              entry={entry}
              walletNames={walletNames}
              onEdit={() => onEdit(entry)}
              onMore={() => onMore(entry)}
              onDelete={() => onDelete(entry)}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function SavingRow({
  entry,
  walletNames,
  onEdit,
  onDelete,
  onMore,
}: {
  entry: WalletHistoryEntry;
  walletNames: Map<string, string>;
  onEdit: () => void;
  onDelete: () => void;
  onMore: () => void;
}) {
  const incoming = entry.delta > 0;
  const title =
    entry.type === "income"
      ? incomeDisplayName(entry)
      : `${
          incoming
            ? `Từ ${walletNames.get(entry.from_wallet_id) ?? "ví khác"}`
            : `Sang ${walletNames.get(entry.to_wallet_id) ?? "ví khác"}`
        }${entry.note.trim() ? ` (${entry.note.trim()})` : ""}`;
  const Icon =
    entry.type === "income"
      ? ArrowDownLeft
      : incoming
        ? ArrowDownLeft
        : ArrowUpRight;
  return (
    <li className="flex items-center gap-3 py-2.5">
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
          incoming ? "bg-income/15 text-income" : "bg-danger/15 text-danger"
        }`}
      >
        <Icon size={18} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <Marquee
            text={title}
            className="min-w-0 flex-1 text-sm font-medium"
          />
          <p
            className={`tabular shrink-0 text-sm font-semibold whitespace-nowrap ${incoming ? "text-income" : "text-danger"}`}
          >
            {incoming ? "+" : "−"}
            {formatMoney(Math.abs(entry.delta))}
          </p>
        </div>
        <div className="flex items-baseline justify-between gap-2 text-xs text-muted">
          <p className="tabular shrink-0">{formatDate(entry.at)}</p>
          <p className="tabular truncate">
            Số dư {formatMoney(entry.balanceAfter)}
          </p>
        </div>
      </div>
      <RowActions onEdit={onEdit} onDelete={onDelete} onMore={onMore} />
    </li>
  );
}

function HistoryRow({
  item,
  spendingWalletId,
  walletNames,
  onEdit,
  onDelete,
  onMore,
}: {
  item: HistoryItem;
  /** Ví đang xem: tiền vào ví này màu xanh (+), tiền ra khỏi ví này màu đỏ (−). */
  spendingWalletId: string | undefined;
  walletNames: Map<string, string>;
  onEdit: () => void;
  onDelete: () => void;
  onMore: () => void;
}) {
  const isIncome = item.type === "income";
  const incoming = isIncome || item.to_wallet_id === spendingWalletId;
  const title = isIncome
    ? `${incomeDisplayName(item)} → ${walletNames.get(item.wallet_id) ?? "Ví"}`
    : `${walletNames.get(item.from_wallet_id) ?? "Ví"} → ${walletNames.get(item.to_wallet_id) ?? "Ví"}`;
  const Icon = incoming ? ArrowDownLeft : ArrowUpRight;
  return (
    <li className="flex items-center gap-3 py-2.5">
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
          incoming ? "bg-income/15 text-income" : "bg-danger/15 text-danger"
        }`}
      >
        <Icon size={18} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{title}</p>
        <p className="truncate text-xs text-muted">
          {formatDate(item.at)}
          {!isIncome && item.note ? ` · ${item.note}` : ""}
        </p>
      </div>
      <span
        className={`tabular text-sm font-semibold whitespace-nowrap ${incoming ? "text-income" : "text-danger"}`}
      >
        {incoming ? "+" : "−"}
        {formatMoney(item.amount)}
      </span>
      <RowActions onEdit={onEdit} onDelete={onDelete} onMore={onMore} />
    </li>
  );
}

/** Chi tiêu được tính vào kỳ sau kỳ của ngày chi (xài thẻ tín dụng, trả sau). */
function isDeferred(e: Expense): boolean {
  return e.period_month !== monthKey(monthOf(new Date(e.spent_at)));
}

/** Tiêu đề ngắn của một mục lịch sử (dùng cho menu thao tác). */
function historyTitle(item: HistoryItem, walletNames: Map<string, string>) {
  return item.type === "income"
    ? incomeDisplayName(item)
    : `${walletNames.get(item.from_wallet_id) ?? "Ví"} → ${walletNames.get(item.to_wallet_id) ?? "Ví"}`;
}

/** Điện thoại: 1 nút "⋯" mở menu. Máy tính: hiện sẵn nút sửa và xóa. */
function RowActions({
  onEdit,
  onDelete,
  onMore,
}: {
  onEdit: () => void;
  onDelete: () => void;
  onMore: () => void;
}) {
  return (
    <>
      <button
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-surface-2 md:hidden"
        onClick={onMore}
        aria-label="Thao tác"
      >
        <MoreHorizontal size={18} />
      </button>
      <span className="hidden shrink-0 gap-1 md:inline-flex">
        <IconButton label="Sửa" onClick={onEdit}>
          <Pencil size={16} />
        </IconButton>
        <IconButton label="Xóa" danger onClick={onDelete}>
          <Trash2 size={16} />
        </IconButton>
      </span>
    </>
  );
}

function describeHistoryDelete(
  item: HistoryItem,
  walletNames: Map<string, string>,
) {
  if (item.type === "income") {
    return `Xóa khoản ${incomeDisplayName(item)} ${formatMoney(item.amount)} ngày ${formatDate(item.at)}. ${
      walletNames.get(item.wallet_id) ?? "Ví"
    } sẽ bị trừ lại số tiền này.`;
  }
  return `Xóa lần chuyển ${formatMoney(item.amount)} ngày ${formatDate(item.at)}. Tiền sẽ quay về ${
    walletNames.get(item.from_wallet_id) ?? "ví gốc"
  }.`;
}

function IconButton({
  label,
  danger,
  onClick,
  children,
}: {
  label: string;
  danger?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-surface-2 ${
        danger ? "hover:text-danger" : "hover:text-fg"
      }`}
    >
      {children}
    </button>
  );
}
