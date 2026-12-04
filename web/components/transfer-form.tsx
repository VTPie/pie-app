"use client";

import { ArrowDownUp } from "lucide-react";
import { useState, type FormEvent } from "react";
import { dateInputToIso, formatMoney, localDateKey } from "@/lib/format";
import { useAddTransfer, useUpdateTransfer } from "@/lib/queries";
import type { Transfer, WalletBalance, WalletKind } from "@/lib/supabase";
import { Button, ErrorText, MoneyInput, Sheet, TextField } from "./ui";

/** Chuyển tiền qua lại giữa Ví chi tiêu và Ví tiết kiệm (editing = null), hoặc sửa lần chuyển đã có. */
export function TransferSheet({
  open,
  wallets,
  editing = null,
  initialFrom = "spending",
  onClose,
}: {
  open: boolean;
  wallets: WalletBalance[];
  editing?: Transfer | null;
  initialFrom?: WalletKind;
  onClose: () => void;
}) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={editing ? "Sửa lần chuyển ví" : "Chuyển tiền giữa 2 ví"}
    >
      <TransferForm
        wallets={wallets}
        editing={editing}
        initialFrom={initialFrom}
        onDone={onClose}
      />
    </Sheet>
  );
}

function TransferForm({
  wallets,
  editing,
  initialFrom,
  onDone,
}: {
  wallets: WalletBalance[];
  editing: Transfer | null;
  initialFrom: WalletKind;
  onDone: () => void;
}) {
  const add = useAddTransfer();
  const update = useUpdateTransfer();
  const mutation = editing ? update : add;

  const [fromKind, setFromKind] = useState<WalletKind>(
    () =>
      wallets.find((w) => w.id === editing?.from_wallet_id)?.kind ??
      initialFrom,
  );
  const [amount, setAmount] = useState(editing?.amount ?? 0);
  const [note, setNote] = useState(editing?.note ?? "");
  const [maxDate] = useState(() => localDateKey(new Date()));
  const [date, setDate] = useState(() =>
    localDateKey(editing ? new Date(editing.transferred_at) : new Date()),
  );
  const [error, setError] = useState<string | null>(null);

  /** Số dư khi sửa: bỏ ảnh hưởng của chính lần chuyển đang sửa. */
  function available(w: WalletBalance): number {
    if (!editing) return w.balance;
    if (w.id === editing.from_wallet_id) return w.balance + editing.amount;
    if (w.id === editing.to_wallet_id) return w.balance - editing.amount;
    return w.balance;
  }

  const from = wallets.find((w) => w.kind === fromKind);
  const to = wallets.find((w) => w.kind !== fromKind);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!from || !to) return setError("Chưa tải được thông tin ví.");
    if (amount <= 0) return setError("Nhập số tiền lớn hơn 0.");
    if (amount > available(from)) {
      return setError(
        `${from.name} chỉ còn ${formatMoney(available(from))}, không đủ để chuyển.`,
      );
    }
    if (editing && (!date || date > maxDate))
      return setError("Ngày chuyển không được sau hôm nay.");
    const input = { fromWalletId: from.id, toWalletId: to.id, amount, note };
    try {
      if (editing) {
        await update.mutateAsync({
          ...input,
          id: editing.id,
          transferredAt: dateInputToIso(date, new Date(editing.transferred_at)),
        });
      } else {
        await add.mutateAsync(input);
      }
      onDone();
    } catch {
      /* lỗi hiển thị qua mutation.error */
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 rounded-2xl bg-surface-2 p-3">
        <WalletLine
          label="Từ"
          wallet={from}
          balance={from && available(from)}
        />
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => {
              setFromKind(fromKind === "spending" ? "saving" : "spending");
              setError(null);
            }}
            className="flex h-9 items-center gap-1.5 rounded-full bg-surface px-3 text-sm font-medium text-primary shadow-sm"
            aria-label="Đổi chiều chuyển"
          >
            <ArrowDownUp size={16} /> Đổi chiều
          </button>
        </div>
        <WalletLine label="Đến" wallet={to} balance={to && available(to)} />
      </div>

      <MoneyInput
        label="Số tiền chuyển"
        value={amount}
        onChange={setAmount}
        autoFocus={!editing}
      />

      <TextField
        label="Ghi chú (không bắt buộc)"
        value={note}
        onChange={setNote}
        placeholder="Ví dụ: Trích tiết kiệm tháng 12"
      />

      {editing && (
        <TextField
          label="Ngày chuyển"
          type="date"
          value={date}
          max={maxDate}
          onChange={setDate}
          required
        />
      )}

      <ErrorText error={error ?? mutation.error} />

      <Button
        type="submit"
        className="h-12 text-base"
        loading={mutation.isPending}
      >
        {editing ? "Lưu thay đổi" : "Chuyển tiền"}
      </Button>
    </form>
  );
}

function WalletLine({
  label,
  wallet,
  balance,
}: {
  label: string;
  wallet?: WalletBalance;
  balance?: number;
}) {
  return (
    <div className="flex items-center justify-between rounded-xl bg-surface px-3 py-2.5">
      <div>
        <p className="text-xs text-muted">{label}</p>
        <p className="font-semibold">{wallet?.name ?? "…"}</p>
      </div>
      <p className="tabular text-sm text-muted">
        {balance !== undefined ? formatMoney(balance) : ""}
      </p>
    </div>
  );
}
